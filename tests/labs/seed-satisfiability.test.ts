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
