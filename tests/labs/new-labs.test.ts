import { describe, expect, it } from "vitest";
import {
  computeDcCircuit,
  createInitialElectronicsState,
  evaluateElectronicsCondition,
  evaluateLogicGate,
  GATES,
  type LogicGate,
} from "../../src/labs/electronics-circuit/circuit-logic.ts";
import {
  computeLinearRegression,
  computeNormalStats,
  createInitialStatsState,
  evaluateStatsCondition,
  standardNormalCdf,
} from "../../src/labs/stats-data/stats-logic.ts";
import {
  canonicalPitchClass,
  createInitialMusicState,
  describeInterval,
  evaluateMusicCondition,
  getIntervalNotes,
  getProgressionNotes,
  getScaleNotes,
  getTriadNotes,
  midiToFrequency,
  midiToNoteName,
  noteToFrequency,
  noteToMidi,
} from "../../src/labs/music-theory/music-logic.ts";
import {
  computeGameTheory,
  computeSupplyDemand,
  createInitialEconomicsState,
  evaluateEconomicsCondition,
} from "../../src/labs/economics-sim/economics-logic.ts";
import {
  createInitialGeneralInkState,
  evaluateGeneralInkCondition,
} from "../../src/labs/general-ink/GeneralInkLab.tsx";
import {
  validateConditionForLab,
  splitConditionAtoms,
  getConditionVerb,
  LAB_CONDITION_VERBS,
} from "../../src/labs/condition-catalog.ts";
import { ALL_LAB_IDS, LAB_METADATA } from "../../src/labs/registry.ts";
import { LAB_IDS } from "../../src/curriculum/schema.ts";

describe("Electronics & Digital Logic Lab", () => {
  it("solves series, parallel, and mixed DC circuits deterministically", () => {
    const series = computeDcCircuit({
      voltage: 9,
      r1: 10,
      r2: 20,
      r3: 30,
      topology: "series",
      switchClosed: true,
    });
    expect(series.equivalentR).toBe(30);
    expect(series.current).toBeCloseTo(0.3, 6);
    expect(series.power).toBeCloseTo(2.7, 6);
    expect(series.ledOn).toBe(true);

    const parallel = computeDcCircuit({
      voltage: 12,
      r1: 20,
      r2: 30,
      r3: 30,
      topology: "parallel",
      switchClosed: true,
    });
    expect(parallel.equivalentR).toBe(12);
    expect(parallel.current).toBeCloseTo(1, 6);

    const mixed = computeDcCircuit({
      voltage: 10,
      r1: 10,
      r2: 20,
      r3: 20,
      topology: "mixed",
      switchClosed: true,
    });
    // r2 || r3 = 10, in series with r1 -> 20 ohms
    expect(mixed.equivalentR).toBe(20);
    expect(mixed.current).toBeCloseTo(0.5, 6);

    const openSwitch = computeDcCircuit({
      voltage: 9,
      r1: 10,
      r2: 20,
      r3: 30,
      topology: "series",
      switchClosed: false,
    });
    expect(openSwitch.current).toBe(0);
    expect(openSwitch.ledOn).toBe(false);
  });

  it("matches every gate truth table including half-adder sum and carry", () => {
    const expected: Record<LogicGate, Array<[boolean, boolean, number, number]>> = {
      AND: [
        [false, false, 0, 0],
        [false, true, 0, 0],
        [true, false, 0, 0],
        [true, true, 1, 0],
      ],
      OR: [
        [false, false, 0, 0],
        [false, true, 1, 0],
        [true, false, 1, 0],
        [true, true, 1, 0],
      ],
      XOR: [
        [false, false, 0, 0],
        [false, true, 1, 0],
        [true, false, 1, 0],
        [true, true, 0, 0],
      ],
      NAND: [
        [false, false, 1, 0],
        [false, true, 1, 0],
        [true, false, 1, 0],
        [true, true, 0, 0],
      ],
      HALF_ADDER: [
        [false, false, 0, 0],
        [false, true, 1, 0],
        [true, false, 1, 0],
        [true, true, 0, 1],
      ],
    };
    for (const gate of GATES) {
      for (const [a, b, out, carry] of expected[gate]) {
        const res = evaluateLogicGate(gate, a, b);
        if (gate === "HALF_ADDER") {
          expect(res.sum).toBe(out);
          expect(res.carry).toBe(carry);
          expect(res.label).toBe(`SUM=${out}, CARRY=${carry}`);
        } else {
          expect(res.out).toBe(out);
          expect(res.carry).toBe(0);
        }
      }
    }
  });

  it("evaluates mastery conditions against live state", () => {
    const state = createInitialElectronicsState({
      mode: "logic",
      gate: "HALF_ADDER",
      inputA: true,
      inputB: true,
    });
    state.verifiedTruthRows = 4;
    expect(evaluateElectronicsCondition(state, "mode_is:logic")).toBe(true);
    expect(evaluateElectronicsCondition(state, "gate_is:HALF_ADDER")).toBe(true);
    expect(evaluateElectronicsCondition(state, "sum_is:0&&carry_is:1")).toBe(true);
    expect(evaluateElectronicsCondition(state, "truth_table_complete")).toBe(true);
    expect(evaluateElectronicsCondition(state, "truth_table_rows_gte:5")).toBe(false);

    const dc = createInitialElectronicsState({ topology: "parallel", voltage: 12, r1: 20, r2: 30 });
    expect(evaluateElectronicsCondition(dc, "mode_is:dc&&current_gte:1")).toBe(true);
    expect(evaluateElectronicsCondition(dc, "topology_is:series")).toBe(false);
    expect(evaluateElectronicsCondition(dc, "current_near:1,0.05")).toBe(true);
  });
});

describe("Statistics & Data Lab", () => {
  it("computes normal distribution tails and CDF accurately", () => {
    expect(standardNormalCdf(0)).toBeCloseTo(0.5, 6);
    expect(standardNormalCdf(1.96)).toBeCloseTo(0.975, 4);
    expect(standardNormalCdf(-1.96)).toBeCloseTo(0.025, 4);

    const z0 = computeNormalStats(0, 1, 0);
    expect(z0.leftTail).toBeCloseTo(0.5, 6);
    expect(z0.rightTail).toBeCloseTo(0.5, 6);
    expect(z0.betweenNegZAndZ).toBeCloseTo(0, 6);

    const z196 = computeNormalStats(0, 1, 1.96);
    expect(z196.x).toBeCloseTo(1.96, 6);
    expect(z196.rightTail).toBeLessThanOrEqual(0.0251);
    expect(z196.rightTail).toBeGreaterThanOrEqual(0.0249);
    expect(z196.betweenNegZAndZ).toBeCloseTo(0.95, 4);

    const shifted = computeNormalStats(10, 2, 1);
    expect(shifted.x).toBe(12);
  });

  it("fits least-squares regression and recomputes R² with outliers", () => {
    const perfect = computeLinearRegression([
      { id: "a", x: 1, y: 3 },
      { id: "b", x: 2, y: 5 },
      { id: "c", x: 3, y: 7 },
      { id: "d", x: 4, y: 9 },
    ]);
    expect(perfect.slope).toBeCloseTo(2, 10);
    expect(perfect.intercept).toBeCloseTo(1, 10);
    expect(perfect.r2).toBeCloseTo(1, 10);
    expect(perfect.correlation).toBeCloseTo(1, 10);
    expect(perfect.sse).toBeCloseTo(0, 10);

    const withOutlier = computeLinearRegression([
      { id: "a", x: 1, y: 3 },
      { id: "b", x: 2, y: 5 },
      { id: "c", x: 3, y: 7 },
      { id: "d", x: 10, y: 0 },
    ]);
    expect(withOutlier.r2).toBeLessThan(perfect.r2);
    expect(withOutlier.sse).toBeGreaterThan(0);
    expect(Number.isFinite(withOutlier.slope)).toBe(true);

    const empty = computeLinearRegression([]);
    expect(empty.n).toBe(0);
    expect(empty.r2).toBe(0);
  });

  it("evaluates stats conditions for both modes", () => {
    const state = createInitialStatsState({ mode: "normal", mu: 0, sigma: 1, z: 1.96 });
    expect(evaluateStatsCondition(state, "mode_is:normal&&z_gte:1.96&&right_tail_lte:0.05")).toBe(true);
    expect(evaluateStatsCondition(state, "z_near:1.96,0.1&&between_gte:0.9")).toBe(true);
    expect(evaluateStatsCondition(state, "left_tail_gte:0.9")).toBe(true);
    expect(evaluateStatsCondition(state, "left_tail_lte:0.05")).toBe(false);

    const reg = createInitialStatsState({
      mode: "regression",
      points: [
        { x: 1, y: 3 },
        { x: 2, y: 5 },
        { x: 3, y: 7 },
        { x: 4, y: 9 },
      ],
    });
    expect(evaluateStatsCondition(reg, "mode_is:regression&&r2_gte:0.99&&slope_gte:1.5")).toBe(true);
    expect(evaluateStatsCondition(reg, "point_count_gte:4&&intercept_near:1,0.1")).toBe(true);
    expect(evaluateStatsCondition(reg, "correlation_gte:0.99")).toBe(true);

    const outlier = createInitialStatsState({
      mode: "regression",
      points: [
        { x: 1, y: 3 },
        { x: 2, y: 5 },
        { x: 3, y: 7 },
        { x: 10, y: 0 },
      ],
    });
    expect(evaluateStatsCondition(outlier, "has_outlier")).toBe(true);
    expect(evaluateStatsCondition(reg, "has_outlier")).toBe(false);
  });
});

describe("Music Theory & Ear Training Lab", () => {
  it("maps pitches, frequencies, scales, intervals, triads, and progressions", () => {
    expect(noteToMidi("C4")).toBe(60);
    expect(noteToMidi("A4")).toBe(69);
    expect(noteToFrequency("A4")).toBeCloseTo(440, 8);
    expect(midiToFrequency(69)).toBeCloseTo(440, 8);
    expect(midiToFrequency(81)).toBeCloseTo(880, 8);
    expect(midiToNoteName(60)).toBe("C4");
    expect(midiToNoteName(61)).toBe("C#4");
    expect(canonicalPitchClass("Db")).toBe("C#");
    expect(canonicalPitchClass("g")).toBe("G");
    expect(canonicalPitchClass("not-a-note")).toBe("C");

    expect(getScaleNotes("C")).toEqual(["C4", "D4", "E4", "F4", "G4", "A4", "B4"]);
    expect(getScaleNotes("G")[0]).toBe("G4");
    expect(getIntervalNotes("C4", 7)).toEqual(["C4", "G4"]);
    expect(getIntervalNotes("C4", 4)).toEqual(["C4", "E4"]);
    expect(getTriadNotes("C", "major")).toEqual(["C4", "E4", "G4"]);
    expect(getTriadNotes("E", "minor")).toEqual(["E4", "G4", "B4"]);
    expect(getTriadNotes("B", "diminished")).toEqual(["B4", "D5", "F5"]);
    expect(getProgressionNotes("C", [1, 4, 5, 1])).toHaveLength(12);
    expect(getProgressionNotes("C", [1, 4, 5]).slice(0, 3)).toEqual(["C4", "E4", "G4"]);
    expect(getProgressionNotes("C", [4, 5, 1]).slice(0, 3)).toEqual(["F4", "A4", "C5"]);
    expect(describeInterval(7)).toBe("Perfect 5th");
    expect(describeInterval(13)).toBe("13 semitones");
  });

  it("evaluates music conditions from live selection and playback state", () => {
    const state = createInitialMusicState({
      selectedNote: "D4",
      selectedKey: "G",
      lastIntervalSemitones: 7,
      lastIntervalRoot: "C4",
      lastTriadRoot: "C4",
      lastTriadQuality: "major",
      lastProgressionKey: "C",
      lastProgressionDegrees: [1, 4, 5, 1],
    });
    state.audioSequence = ["C4", "G4"];
    expect(evaluateMusicCondition(state, "note_is:D4&&key_is:G")).toBe(true);
    expect(evaluateMusicCondition(state, "interval_semitones:7&&interval_near:7,0.5")).toBe(true);
    expect(evaluateMusicCondition(state, "triad_quality:major|minor&&triad_root_is:C")).toBe(true);
    expect(evaluateMusicCondition(state, "progression_length_gte:4&&progression_contains_degree:5")).toBe(true);
    expect(evaluateMusicCondition(state, "progression_key_is:C&&has_notes")).toBe(true);
    expect(evaluateMusicCondition(state, "note_octave_gte:4&&note_octave_lte:4")).toBe(true);
    expect(evaluateMusicCondition(state, "note_octave_gte:5")).toBe(false);

    const empty = createInitialMusicState({ selectedNote: "C4", selectedKey: "C" });
    expect(evaluateMusicCondition(empty, "interval_semitones:7")).toBe(false);
    expect(evaluateMusicCondition(empty, "triad_quality:major")).toBe(false);
    expect(evaluateMusicCondition(empty, "has_notes")).toBe(false);
  });
});

describe("Economics & Game Theory Lab", () => {
  it("recomputes equilibrium price, quantity, and surplus on every shift", () => {
    const base = computeSupplyDemand(0, 0);
    expect(base.price).toBeCloseTo(22, 8);
    expect(base.quantity).toBeCloseTo(76, 8);
    expect(base.consumerSurplus).toBeCloseTo(0.5 * 76 * (60 - 22), 8);
    expect(base.producerSurplus).toBeCloseTo(0.5 * 76 * (22 + 10 / 3), 8);
    expect(base.totalSurplus).toBeCloseTo(base.consumerSurplus + base.producerSurplus, 8);

    const demandUp = computeSupplyDemand(10, 0);
    expect(demandUp.price).toBeCloseTo(24, 8);
    expect(demandUp.quantity).toBeCloseTo(82, 8);
    expect(demandUp.price).toBeGreaterThan(base.price);
    expect(demandUp.quantity).toBeGreaterThan(base.quantity);

    const supplyUp = computeSupplyDemand(0, 10);
    expect(supplyUp.price).toBeCloseTo(20, 8);
    expect(supplyUp.quantity).toBeCloseTo(80, 8);
    expect(supplyUp.price).toBeLessThan(base.price);
  });

  it("finds unique, multiple, and zero pure Nash equilibria for arbitrary payoffs", () => {
    // Classic Prisoner's Dilemma defaults: Defect strictly dominates for both.
    const pdState = createInitialEconomicsState({ mode: "game-theory" });
    const pd = computeGameTheory(pdState);
    expect(pd.rowPayoffs).toEqual([[3, -2], [5, 1]]);
    expect(pd.colPayoffs).toEqual([[3, 5], [-2, 1]]);
    expect(pd.rowBestResponse).toEqual([1, 1]);
    expect(pd.colBestResponse).toEqual([1, 1]);
    expect(pd.nashEquilibria).toEqual([{ row: 1, col: 1 }]);
    expect(evaluateEconomicsCondition(pdState, "mode_is:game-theory&&nash_count_is:1")).toBe(true);
    expect(evaluateEconomicsCondition(pdState, "nash_cell_is:1,1")).toBe(true);
    expect(evaluateEconomicsCondition(pdState, "row_defect_strictly_dominant&&col_defect_strictly_dominant")).toBe(true);
    expect(evaluateEconomicsCondition(pdState, "row_best_response_is:0,1")).toBe(true);
    expect(evaluateEconomicsCondition(pdState, "col_best_response_is:1,1")).toBe(true);
    expect(evaluateEconomicsCondition(pdState, "nash_cell_is:0,0")).toBe(false);

    // Stag Hunt: (Cooperate, Cooperate) and (Defect, Defect) are both Nash.
    const stag = computeGameTheory({
      rowSilentColSilent: 4, rowSilentColConfess: 0, rowConfessColSilent: 3, rowConfessColConfess: 3,
      colSilentColSilent: 4, colSilentColConfess: 3, colConfessColSilent: 0, colConfessColConfess: 3,
    });
    expect(stag.nashEquilibria).toEqual(
      expect.arrayContaining([{ row: 0, col: 0 }, { row: 1, col: 1 }]),
    );
    expect(stag.nashEquilibria).toHaveLength(2);

    // Matching Pennies: no pure-strategy equilibrium.
    const matching = createInitialEconomicsState({
      mode: "game-theory",
      rowSilentColSilent: 1, rowSilentColConfess: -1, rowConfessColSilent: -1, rowConfessColConfess: 1,
      colSilentColSilent: -1, colSilentColConfess: 1, colConfessColSilent: 1, colConfessColConfess: -1,
    });
    expect(computeGameTheory(matching).nashEquilibria).toHaveLength(0);
    expect(evaluateEconomicsCondition(matching, "nash_count_is:0")).toBe(true);
    expect(evaluateEconomicsCondition(matching, "row_defect_strictly_dominant")).toBe(false);

    const supplyDemand = createInitialEconomicsState({ demandShift: 10, mode: "supply-demand" });
    expect(evaluateEconomicsCondition(supplyDemand, "mode_is:supply-demand&&price_gte:24&&quantity_gte:80")).toBe(true);
    expect(evaluateEconomicsCondition(supplyDemand, "demand_shift_gte:10&&supply_shift_lte:0")).toBe(true);
    expect(evaluateEconomicsCondition(supplyDemand, "consumer_surplus_gte:1000&&total_surplus_gte:2000")).toBe(true);
  });
});

describe("General Ink fallback and condition catalog", () => {
  it("evaluates general ink reflection and annotation conditions", () => {
    const empty = createInitialGeneralInkState({});
    expect(evaluateGeneralInkCondition(empty, "reflection_written")).toBe(false);
    const filled = createInitialGeneralInkState({
      reflection: "A variable is a name bound to an object in memory.",
      annotations: 2,
    });
    expect(evaluateGeneralInkCondition(filled, "reflection_written")).toBe(true);
    expect(evaluateGeneralInkCondition(filled, "reflection_gte:40&&annotations_gte:2")).toBe(true);
    expect(evaluateGeneralInkCondition(filled, "annotations_gte:3")).toBe(false);
  });

  it("keeps registry metadata and condition catalog aligned with the schema lab enum", () => {
    expect(ALL_LAB_IDS).toEqual([...LAB_IDS]);
    expect(Object.keys(LAB_METADATA).sort()).toEqual([...LAB_IDS].sort());
    expect(Object.keys(LAB_CONDITION_VERBS).sort()).toEqual([...LAB_IDS].sort());
    for (const labId of LAB_IDS) {
      expect(LAB_CONDITION_VERBS[labId].length).toBeGreaterThan(0);
      expect(LAB_METADATA[labId].supportedActions.length).toBeGreaterThan(0);
    }
  });

  it("validates condition syntax and rejects unknown verbs or malformed expressions", () => {
    expect(validateConditionForLab("visual-math", "slices_gte:32").valid).toBe(true);
    expect(validateConditionForLab("visual-math", "slices_gte:32&&slope_lte:-1").valid).toBe(true);
    expect(validateConditionForLab("visual-math", "(slices_gte:32||radius_gte:3)&&mode_is:calculus").valid).toBe(true);

    const unknown = validateConditionForLab("visual-math", "teleport_gte:5");
    expect(unknown.valid).toBe(false);
    expect(unknown.unknownVerbs).toContain("teleport_gte");

    expect(validateConditionForLab("visual-math", "slices_gte:32&&").valid).toBe(false);
    expect(validateConditionForLab("visual-math", "(slices_gte:32").valid).toBe(false);
    expect(validateConditionForLab("visual-math", "").valid).toBe(false);
    // A verb valid in another lab is still rejected in the wrong lab.
    expect(validateConditionForLab("visual-math", "var_equals:x=2").valid).toBe(false);
    // Atom splitting strips grouping parentheses and boolean operators.
    expect(splitConditionAtoms("(a_gte:1&&b_lte:2)||c_is:x")).toEqual(["a_gte:1", "b_lte:2", "c_is:x"]);
    expect(getConditionVerb("slices_gte:16")).toBe("slices_gte");
  });
});
