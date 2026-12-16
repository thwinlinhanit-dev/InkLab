import { describe, expect, it } from "vitest";
import { SEED_TOPICS } from "../../src/curriculum/seed/topics.ts";
import { createInitialChemistryState, evaluateChemistryCondition } from "../../src/labs/chemistry-bench/chemistry-logic.ts";
import { createInitialOpticsState, evaluateOpticsCondition } from "../../src/labs/ray-optics/optics-logic.ts";
import { createInitialProbabilityState, evaluateProbabilityCondition } from "../../src/labs/probability-bayes/probability-logic.ts";
import { createInitialElectronicsState, evaluateElectronicsCondition } from "../../src/labs/electronics-circuit/circuit-logic.ts";
import { createInitialStatsState, evaluateStatsCondition } from "../../src/labs/stats-data/stats-logic.ts";
import { createInitialMusicState, evaluateMusicCondition } from "../../src/labs/music-theory/music-logic.ts";
import { createInitialEconomicsState, evaluateEconomicsCondition } from "../../src/labs/economics-sim/economics-logic.ts";
import { createInitialLinearAlgebraState, evaluateLinearAlgebraCondition } from "../../src/labs/linear-algebra/linear-algebra-logic.ts";
import { createInitialGeneticsState, evaluateGeneticsCondition } from "../../src/labs/genetics/genetics-logic.ts";
import { evaluateMathCondition } from "../../src/labs/visual-math/math-conditions.ts";
import { evaluatePhysicsCondition } from "../../src/labs/physics-motion/physics-conditions.ts";
import { runLocalPythonFallback } from "../../src/labs/python-trace/fallback-tracer.ts";
import { evaluatePythonCondition } from "../../src/labs/python-trace/trace-types.ts";

function seedTopic(id: string) {
  const topic = SEED_TOPICS.find((item) => item.id === id);
  if (!topic) throw new Error(`missing seed topic ${id}`);
  return topic;
}

describe("new and backfilled seed topics are reachable", () => {
  it("chemistry seed topics start unmet and become satisfied at their target states", () => {
    for (const [id, target] of [
      ["chem.solutions.dilution", { finalVolumeMl: 500 }],
      ["chem.acids.strong_ph", { phMolarity: 0.01 }],
      ["chem.acids.titration", { titrantVolumeMl: 25 }],
    ] as const) {
      const topic = seedTopic(id);
      const initial = createInitialChemistryState(topic.initialLabConfig);
      expect(evaluateChemistryCondition(initial, topic.assessmentCondition)).toBe(false);
      const goal = createInitialChemistryState({ ...initial, ...target });
      expect(evaluateChemistryCondition(goal, topic.assessmentCondition)).toBe(true);
    }
  });

  it("optics seed topics start unmet and become satisfied at their target states", () => {
    for (const [id, target] of [
      ["phys.optics.thin_lens", { objectDistanceCm: 20, screenDistanceCm: 20 }],
      ["phys.optics.magnifier", { objectDistanceCm: 5 }],
    ] as const) {
      const topic = seedTopic(id);
      const initial = createInitialOpticsState(topic.initialLabConfig);
      expect(evaluateOpticsCondition(initial, topic.assessmentCondition)).toBe(false);
      const goal = createInitialOpticsState({ ...initial, ...target });
      expect(evaluateOpticsCondition(goal, topic.assessmentCondition)).toBe(true);
    }
  });

  it("probability seed topics start unmet and become satisfied at their target states", () => {
    const bayes = seedTopic("math.prob.bayes_rare");
    const bayesInitial = createInitialProbabilityState(bayes.initialLabConfig);
    expect(evaluateProbabilityCondition(bayesInitial, bayes.assessmentCondition)).toBe(false);
    const bayesGoal = createInitialProbabilityState({
      ...bayesInitial,
      prior: 0.01,
      sensitivity: 0.99,
      falsePositive: 0.05,
    });
    expect(evaluateProbabilityCondition(bayesGoal, bayes.assessmentCondition)).toBe(true);

    const simulation = seedTopic("math.prob.simulation_convergence");
    const simulationInitial = createInitialProbabilityState(simulation.initialLabConfig);
    expect(evaluateProbabilityCondition(simulationInitial, simulation.assessmentCondition)).toBe(false);
    const simulationGoal = createInitialProbabilityState({ ...simulationInitial, samples: 500 });
    expect(evaluateProbabilityCondition(simulationGoal, simulation.assessmentCondition)).toBe(true);
  });

  it("Wave 2 linear algebra and genetics seed topics start unmet and become satisfied at their targets", () => {
    const shear = seedTopic("math.linalg.shear");
    const shearInitial = createInitialLinearAlgebraState(shear.initialLabConfig);
    expect(evaluateLinearAlgebraCondition(shearInitial, shear.assessmentCondition)).toBe(false);
    const shearGoal = createInitialLinearAlgebraState({ ...shearInitial, m01: 1 });
    expect(evaluateLinearAlgebraCondition(shearGoal, shear.assessmentCondition)).toBe(true);

    const eigen = seedTopic("math.linalg.eigenvalues");
    const eigenInitial = createInitialLinearAlgebraState(eigen.initialLabConfig);
    expect(evaluateLinearAlgebraCondition(eigenInitial, eigen.assessmentCondition)).toBe(false);
    const eigenGoal = createInitialLinearAlgebraState({
      ...eigenInitial,
      m00: 2,
      m01: 0,
      m10: 0,
      m11: 0.5,
    });
    expect(evaluateLinearAlgebraCondition(eigenGoal, eigen.assessmentCondition)).toBe(true);

    const punnett = seedTopic("bio.genetics.punnett_monohybrid");
    const punnettInitial = createInitialGeneticsState(punnett.initialLabConfig);
    expect(evaluateGeneticsCondition(punnettInitial, punnett.assessmentCondition)).toBe(false);
    const punnettGoal = createInitialGeneticsState({
      ...punnettInitial,
      parent1: "Aa",
      parent2: "Aa",
    });
    expect(evaluateGeneticsCondition(punnettGoal, punnett.assessmentCondition)).toBe(true);

    const pedigree = seedTopic("bio.genetics.pedigree_recessive");
    const pedigreeInitial = createInitialGeneticsState(pedigree.initialLabConfig);
    expect(evaluateGeneticsCondition(pedigreeInitial, pedigree.assessmentCondition)).toBe(false);
    const pedigreeGoal = createInitialGeneticsState({
      ...pedigreeInitial,
      inheritanceMode: "autosomal_recessive",
    });
    expect(evaluateGeneticsCondition(pedigreeGoal, pedigree.assessmentCondition)).toBe(true);
  });

  it("backfilled existing-lab topics start unmet and become satisfied at their target states", () => {
    const electronics = seedTopic("elec.dc.ohm_law");
    const electronicsInitial = createInitialElectronicsState(electronics.initialLabConfig);
    expect(evaluateElectronicsCondition(electronicsInitial, electronics.assessmentCondition)).toBe(false);
    const electronicsGoal = createInitialElectronicsState({ ...electronicsInitial, topology: "series" });
    expect(evaluateElectronicsCondition(electronicsGoal, electronics.assessmentCondition)).toBe(true);

    const stats = seedTopic("stats.normal.empirical_tail");
    const statsInitial = createInitialStatsState(stats.initialLabConfig);
    expect(evaluateStatsCondition(statsInitial, stats.assessmentCondition)).toBe(false);
    const statsGoal = createInitialStatsState({ ...statsInitial, z: 1.96 });
    expect(evaluateStatsCondition(statsGoal, stats.assessmentCondition)).toBe(true);

    const music = seedTopic("music.intervals.perfect_fifth");
    const musicInitial = createInitialMusicState(music.initialLabConfig);
    expect(evaluateMusicCondition(musicInitial, music.assessmentCondition)).toBe(false);
    const musicGoal = {
      ...musicInitial,
      lastIntervalSemitones: 7,
      audioSequence: ["C4", "G4"],
    };
    expect(evaluateMusicCondition(musicGoal, music.assessmentCondition)).toBe(true);

    const economics = seedTopic("econ.markets.supply_demand");
    const economicsInitial = createInitialEconomicsState(economics.initialLabConfig);
    expect(evaluateEconomicsCondition(economicsInitial, economics.assessmentCondition)).toBe(false);
    const economicsGoal = createInitialEconomicsState({ ...economicsInitial, demandShift: 10 });
    expect(evaluateEconomicsCondition(economicsGoal, economics.assessmentCondition)).toBe(true);
  });
});

const EXPANDED_TOPIC_TARGETS: Record<string, Record<string, unknown>> = {
  "math.calc.riemann_sum": { mode: "calculus", curveA: 1, rectangles: 32, pointX: 1 },
  "math.calc.tangent_slope": { mode: "calculus", curveA: 2, pointX: 1, rectangles: 16 },
  "math.circle.radius_scaling": { mode: "circle-slice", radius: 4, slices: 32 },
  "sci.phys.elastic_collision": { restitution: 1 },
  "sci.phys.inelastic_collision": { restitution: 0 },
  "sci.phys.oblique_collision_2d": { collisionDim: "2d", collisionAngleDeg: 30 },
  "elec.dc.parallel_current": { topology: "parallel" },
  "elec.dc.closed_switch": { switchClosed: true },
  "elec.logic.half_adder": { inputA: true, inputB: true },
  "stats.normal.empirical_rule_68": { z: 1 },
  "stats.normal.shifted_normal": { mu: 5, sigma: 2, z: 2 },
  "stats.regression.least_squares": {
    points: [
      { x: 1, y: 3 },
      { x: 2, y: 5 },
      { x: 3, y: 7 },
      { x: 4, y: 9 },
    ],
  },
  "music.triads.major_triad": { lastTriadRoot: "C", lastTriadQuality: "major" },
  "music.triads.minor_triad": { lastTriadRoot: "A", lastTriadQuality: "minor" },
  "music.progressions.i_iv_v_i": {
    lastProgressionKey: "C",
    lastProgressionDegrees: [1, 4, 5, 1],
  },
  "econ.markets.demand_increase": { demandShift: 10 },
  "econ.markets.supply_increase": { supplyShift: 10 },
  "econ.games.prisoners_dilemma": {
    mode: "game-theory",
    rowSilentColSilent: 3,
    rowSilentColConfess: -2,
    rowConfessColSilent: 5,
    rowConfessColConfess: 1,
    colSilentColSilent: 3,
    colSilentColConfess: 5,
    colConfessColSilent: -2,
    colConfessColConfess: 1,
  },
  "chem.acids.strong_base_ph": { phMolarity: 0.01 },
  "chem.solutions.dilution_factor_20": { finalVolumeMl: 500 },
  "chem.titration.equivalence_point": { titrantVolumeMl: 25 },
  "phys.optics.concave_virtual": {
    lensType: "concave",
    focalLengthCm: 10,
    objectDistanceCm: 10,
    screenDistanceCm: 15,
  },
  "phys.optics.magnified_real_image": { objectDistanceCm: 15, screenDistanceCm: 30 },
  "phys.optics.object_at_focus": { objectDistanceCm: 10 },
  "math.prob.base_rate_neglect": { prior: 0.01, sensitivity: 0.95, falsePositive: 0.05 },
  "math.prob.high_specificity": { falsePositive: 0.005 },
  "math.prob.simulation_posterior": { samples: 2000 },
  "math.linalg.rotation_90": { m00: 0, m01: -1, m10: 1, m11: 0 },
  "math.linalg.projection_rank1": { m11: 0 },
  "math.linalg.composition_order": { mode: "compose", m01: 1, order: "NM" },
  "bio.genetics.testcross_heterozygote": { parent1: "Aa", parent2: "aa" },
  "bio.genetics.autosomal_dominant_cross": {
    parent1: "Aa",
    parent2: "Aa",
    inheritanceMode: "autosomal_dominant",
  },
  "bio.genetics.simulated_offspring": {
    parent1: "Aa",
    parent2: "Aa",
    offspringCount: 200,
    seed: 42,
  },
};

function mathState(cfg: Record<string, unknown>): Parameters<typeof evaluateMathCondition>[0] {
  const num = (key: string, fallback: number) =>
    typeof cfg[key] === "number" ? (cfg[key] as number) : fallback;
  const mode = cfg.mode === "linear-slope" || cfg.mode === "unit-circle" || cfg.mode === "calculus"
    ? cfg.mode
    : "circle-slice";
  return {
    mode,
    slices: num("slices", 8),
    radius: num("radius", 3),
    slope: num("slope", 1),
    intercept: num("intercept", 0),
    angleDeg: num("angleDeg", 45),
    curveA: num("curveA", 1),
    pointX: num("pointX", 1),
    rectangles: num("rectangles", 8),
  };
}

function physicsState(cfg: Record<string, unknown>): Parameters<typeof evaluatePhysicsCondition>[0] {
  const num = (key: string, fallback: number) =>
    typeof cfg[key] === "number" ? (cfg[key] as number) : fallback;
  const mode = cfg.mode === "pendulum" || cfg.mode === "waves" || cfg.mode === "collisions"
    ? cfg.mode
    : "projectile";
  return {
    mode,
    speed: num("speed", 25),
    angleDeg: num("angleDeg", 30),
    gravity: num("gravity", 9.8),
    lengthM: num("lengthM", 1.5),
    releaseDeg: num("releaseDeg", 35),
    freq1: num("freq1", 1),
    freq2: num("freq2", 1),
    phaseDeg: num("phaseDeg", 0),
    simTime: num("simTime", 0.5),
    m1: num("m1", 2),
    m2: num("m2", 3),
    u1: num("u1", 4),
    u2: num("u2", -1),
    restitution: num("restitution", 1),
    collisionDim: cfg.collisionDim === "2d" ? "2d" : "1d",
    collisionAngleDeg: num("collisionAngleDeg", 0),
  };
}

function evaluateExpandedTopic(
  topic: (typeof SEED_TOPICS)[number],
  cfg: Record<string, unknown>,
  withAudio = false,
): boolean {
  switch (topic.labId) {
    case "python-trace":
      return false;
    case "visual-math":
      return evaluateMathCondition(mathState(cfg), topic.assessmentCondition);
    case "physics-motion":
      return evaluatePhysicsCondition(physicsState(cfg), topic.assessmentCondition);
    case "electronics-circuit":
      return evaluateElectronicsCondition(
        createInitialElectronicsState(cfg),
        topic.assessmentCondition,
      );
    case "stats-data":
      return evaluateStatsCondition(createInitialStatsState(cfg), topic.assessmentCondition);
    case "music-theory": {
      const state = createInitialMusicState(cfg);
      return evaluateMusicCondition(
        withAudio ? { ...state, audioSequence: ["C4"] } : state,
        topic.assessmentCondition,
      );
    }
    case "economics-sim":
      return evaluateEconomicsCondition(
        createInitialEconomicsState(cfg),
        topic.assessmentCondition,
      );
    case "chemistry-bench":
      return evaluateChemistryCondition(
        createInitialChemistryState(cfg),
        topic.assessmentCondition,
      );
    case "ray-optics":
      return evaluateOpticsCondition(createInitialOpticsState(cfg), topic.assessmentCondition);
    case "probability-bayes":
      return evaluateProbabilityCondition(
        createInitialProbabilityState(cfg),
        topic.assessmentCondition,
      );
    case "linear-algebra":
      return evaluateLinearAlgebraCondition(
        createInitialLinearAlgebraState(cfg),
        topic.assessmentCondition,
      );
    case "genetics":
      return evaluateGeneticsCondition(createInitialGeneticsState(cfg), topic.assessmentCondition);
    default:
      return false;
  }
}

describe("expanded seed topics are reachable", () => {
  it("adds 33 non-Python topics that start unmet and become satisfied at their target configs", () => {
    expect(Object.keys(EXPANDED_TOPIC_TARGETS)).toHaveLength(33);
    for (const [id, target] of Object.entries(EXPANDED_TOPIC_TARGETS)) {
      const topic = seedTopic(id);
      expect(evaluateExpandedTopic(topic, topic.initialLabConfig), `${id} initial`).toBe(false);
      const goalConfig = { ...topic.initialLabConfig, ...target };
      expect(evaluateExpandedTopic(topic, goalConfig, true), `${id} target`).toBe(true);
    }
  });

  it("adds 3 Python topics whose assessment condition is reached during a deterministic fallback trace", () => {
    const pythonIds = ["py.lists.copy_method", "py.loops.range_sum", "py.functions.call_frame"];
    for (const id of pythonIds) {
      const topic = seedTopic(id);
      expect(evaluatePythonCondition(undefined, topic.assessmentCondition), `${id} initial`).toBe(
        false,
      );
      const code = String(topic.initialLabConfig.code ?? "");
      const result = runLocalPythonFallback(code);
      expect(result.error, `${id} trace error`).toBeNull();
      expect(
        result.steps.some((step) => evaluatePythonCondition(step, topic.assessmentCondition)),
        `${id} reachable in trace`,
      ).toBe(true);
    }
  });
});
