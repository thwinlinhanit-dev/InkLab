import { describe, expect, it } from "vitest";
import { evaluateMathCondition, type VisualMathState } from "../../src/labs/visual-math/math-conditions.ts";
import { evaluatePhysicsCondition, type PhysicsLabState } from "../../src/labs/physics-motion/physics-conditions.ts";
import { createInitialElectronicsState, evaluateElectronicsCondition } from "../../src/labs/electronics-circuit/circuit-logic.ts";
import { createInitialStatsState, evaluateStatsCondition } from "../../src/labs/stats-data/stats-logic.ts";
import { createInitialMusicState, evaluateMusicCondition } from "../../src/labs/music-theory/music-logic.ts";
import { createInitialEconomicsState, evaluateEconomicsCondition } from "../../src/labs/economics-sim/economics-logic.ts";
import { createInitialGeneralInkState, evaluateGeneralInkCondition } from "../../src/labs/general-ink/GeneralInkLab.tsx";
import { evaluatePythonCondition, type TraceStep } from "../../src/labs/python-trace/trace-types.ts";

const mathState: VisualMathState = {
  mode: "circle-slice",
  slices: 8,
  radius: 3,
  slope: 1,
  intercept: 0,
  angleDeg: 45,
  curveA: 1,
  pointX: 1,
  rectangles: 8,
};

const physicsState: PhysicsLabState = {
  mode: "projectile",
  speed: 25,
  angleDeg: 45,
  gravity: 9.8,
  lengthM: 1.5,
  releaseDeg: 35,
  freq1: 1,
  freq2: 1,
  phaseDeg: 0,
  simTime: 0.5,
};

const pythonStep: TraceStep = {
  stepIndex: 2,
  lineNumber: 4,
  locals: { score: "obj_1" },
  heap: { obj_1: { id: "obj_1", type: "int", repr: "15", refs: [] } },
  stdout: "15 10",
};

describe("all lab condition evaluators use shared boolean precedence", () => {
  it("visual-math supports OR and parentheses (including inside AND chains)", () => {
    expect(evaluateMathCondition(mathState, "(slices_gte:99||mode_is:linear-slope)&&radius_gte:3")).toBe(false);
    expect(evaluateMathCondition(mathState, "slices_gte:99||(mode_is:circle-slice&&radius_gte:3)")).toBe(true);
    expect(evaluateMathCondition(mathState, "slices_gte:99&&radius_gte:99||radius_gte:3")).toBe(true);
  });

  it("physics-motion supports nested OR and parentheses", () => {
    expect(evaluatePhysicsCondition(physicsState, "mode_is:waves||(mode_is:projectile&&angle_near:45,1)")).toBe(true);
    expect(evaluatePhysicsCondition(physicsState, "(mode_is:waves||mode_is:projectile)&&angle_near:90,1")).toBe(false);
  });

  it("electronics-circuit supports grouped OR", () => {
    const dc = createInitialElectronicsState({ voltage: 9, r1: 10, r2: 20, topology: "series" });
    expect(
      evaluateElectronicsCondition(dc, "gate_is:OR||(mode_is:dc&&topology_is:series&&current_near:0.3,0.01)"),
    ).toBe(true);
    expect(evaluateElectronicsCondition(dc, "(gate_is:OR||mode_is:logic)&&mode_is:dc")).toBe(false);
  });

  it("stats-data supports grouped OR", () => {
    const normal = createInitialStatsState({ mode: "normal", mu: 0, sigma: 1, z: 1.96 });
    expect(evaluateStatsCondition(normal, "mode_is:regression||(mode_is:normal&&z_near:1.96,0.05)")).toBe(true);
    expect(evaluateStatsCondition(normal, "(mode_is:regression||mode_is:normal)&&z_gte:3")).toBe(false);
  });

  it("music-theory supports OR inside an AND chain", () => {
    const state = createInitialMusicState({ selectedNote: "C4", selectedKey: "C" });
    expect(evaluateMusicCondition(state, "key_is:C&&(interval_semitones:7||note_is:C4)")).toBe(true);
    expect(evaluateMusicCondition(state, "key_is:C&&(interval_semitones:7||note_is:G4)")).toBe(false);
  });

  it("economics-sim supports grouped OR", () => {
    const state = createInitialEconomicsState({ mode: "supply-demand", demandShift: 10 });
    expect(evaluateEconomicsCondition(state, "nash_count_gte:1||(mode_is:supply-demand&&price_gte:24)")).toBe(true);
    expect(evaluateEconomicsCondition(state, "(nash_count_gte:1||mode_is:supply-demand)&&price_gte:30")).toBe(false);
  });

  it("general-ink supports OR inside an AND chain", () => {
    const state = createInitialGeneralInkState({
      reflection: "A variable is a name bound to an object in memory.",
    });
    expect(evaluateGeneralInkCondition(state, "reflection_written&&(annotations_gte:5||reflection_gte:20)")).toBe(true);
    expect(evaluateGeneralInkCondition(state, "reflection_written&&(annotations_gte:5||reflection_gte:500)")).toBe(false);
  });

  it("python-trace keeps precedence with grouped expressions", () => {
    expect(evaluatePythonCondition(pythonStep, "var_equals:score=15&&(stdout_contains:nope||stdout_contains:15 10)")).toBe(true);
    expect(evaluatePythonCondition(pythonStep, "(var_equals:score=15||var_equals:score=99)&&stdout_contains:nope")).toBe(false);
  });
});
