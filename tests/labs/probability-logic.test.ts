import { describe, expect, it, vi } from "vitest";
import {
  SEED_MAX,
  computeBayes,
  createInitialProbabilityState,
  describeProbabilityState,
  evaluateProbabilityCondition,
  mulberry32,
  runSimulation,
} from "../../src/labs/probability-bayes/probability-logic.ts";

describe("Probability & Bayes Studio logic", () => {
  it("computes posterior and positive rate for the rare-disease case", () => {
    const result = computeBayes(0.01, 0.99, 0.05);
    expect(result.positiveRate).toBeCloseTo(0.0594, 10);
    expect(result.posterior).toBeCloseTo(1 / 6, 10);
    expect(result.jointTruePositive).toBeCloseTo(0.0099, 10);
    expect(result.jointFalsePositive).toBeCloseTo(0.0495, 10);
    expect(result.truePositiveRate).toBeCloseTo(0.0099, 10);
    expect(result.falsePositiveRate).toBeCloseTo(0.0495, 10);
  });

  it("handles edge probabilities and zero denominators without NaN", () => {
    const zero = computeBayes(0, 0, 0);
    expect(zero.positiveRate).toBe(0);
    expect(zero.posterior).toBe(0);
    expect(Number.isFinite(zero.posterior)).toBe(true);

    const perfect = computeBayes(1, 1, 0);
    expect(perfect.positiveRate).toBe(1);
    expect(perfect.posterior).toBe(1);

    const noSignal = computeBayes(0.5, 0, 0);
    expect(noSignal.positiveRate).toBe(0);
    expect(noSignal.posterior).toBe(0);
  });

  it("implements deterministic seeded mulberry32 PRNG", () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    const c = mulberry32(43);
    const valuesA = Array.from({ length: 5 }, () => a());
    const valuesB = Array.from({ length: 5 }, () => b());
    const valuesC = Array.from({ length: 5 }, () => c());
    expect(valuesA).toEqual(valuesB);
    expect(valuesA).not.toEqual(valuesC);
    for (const value of valuesA) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it("runs reproducible seeded simulations without Math.random", () => {
    const randomSpy = vi.spyOn(Math, "random");
    const one = runSimulation({ prior: 0.01, sensitivity: 0.99, falsePositive: 0.05, samples: 1000, seed: 42 });
    const two = runSimulation({ prior: 0.01, sensitivity: 0.99, falsePositive: 0.05, samples: 1000, seed: 42 });
    const other = runSimulation({ prior: 0.01, sensitivity: 0.99, falsePositive: 0.05, samples: 1000, seed: 43 });
    expect(randomSpy).not.toHaveBeenCalled();
    randomSpy.mockRestore();

    expect(one).toEqual(two);
    expect(one).not.toEqual(other);
    expect(one.truePositives + one.falsePositives + one.falseNegatives + one.trueNegatives).toBe(1000);
    expect(one.positives).toBe(one.truePositives + one.falsePositives);

    const empty = runSimulation({ prior: 0.01, sensitivity: 0.99, falsePositive: 0.05, samples: 0, seed: 42 });
    expect(empty.positives).toBe(0);
    expect(empty.observedPositiveRate).toBe(0);
    expect(empty.observedPosterior).toBe(0);
    expect(Number.isFinite(empty.observedPosterior)).toBe(true);
  });

  it("converges toward theoretical rates for large seeded samples", () => {
    const sim = runSimulation({ prior: 0.01, sensitivity: 0.99, falsePositive: 0.05, samples: 10000, seed: 42 });
    expect(sim.observedPositiveRate).toBeCloseTo(0.0594, 2);
    expect(Math.abs(sim.observedPositiveRate - 0.0594)).toBeLessThan(0.015);
    expect(Math.abs(sim.observedPosterior - 1 / 6)).toBeLessThan(0.05);

    const seedConditionSim = runSimulation({
      prior: 0.01,
      sensitivity: 0.99,
      falsePositive: 0.05,
      samples: 500,
      seed: 42,
    });
    expect(Math.abs(seedConditionSim.observedPositiveRate - 0.059)).toBeLessThanOrEqual(0.015);
  });

  it("clamps config bounds and reports zero-positive edge cases in summaries", () => {
    const clamped = createInitialProbabilityState({
      mode: "simulation",
      prior: -2,
      sensitivity: 5,
      falsePositive: -0.5,
      samples: 999999,
      seed: -17,
    });
    expect(clamped.prior).toBe(0);
    expect(clamped.sensitivity).toBe(1);
    expect(clamped.falsePositive).toBe(0);
    expect(clamped.samples).toBe(10000);
    expect(clamped.seed).toBe(0);

    const highSeed = createInitialProbabilityState({ seed: SEED_MAX + 100 });
    expect(highSeed.seed).toBe(SEED_MAX);

    const noPositivesBayes = createInitialProbabilityState({
      mode: "bayes",
      prior: 0.5,
      sensitivity: 0,
      falsePositive: 0,
    });
    expect(computeBayes(noPositivesBayes.prior, noPositivesBayes.sensitivity, noPositivesBayes.falsePositive).positiveRate).toBe(0);
    expect(describeProbabilityState(noPositivesBayes)).toContain("No positive tests are possible");

    const noPositivesSim = createInitialProbabilityState({
      mode: "simulation",
      prior: 0,
      sensitivity: 0,
      falsePositive: 0,
      samples: 100,
      seed: 42,
    });
    expect(describeProbabilityState(noPositivesSim)).toContain("No positive tests were observed");

    const emptySim = createInitialProbabilityState({
      mode: "simulation",
      prior: 0.01,
      sensitivity: 0.99,
      falsePositive: 0.05,
      samples: 0,
      seed: 42,
    });
    expect(describeProbabilityState(emptySim)).toContain("no trials yet");
  });

  it("sanitizes hostile restore snapshots and reproduces seeded simulation outcomes", () => {
    const restored = createInitialProbabilityState({
      mode: "simulation",
      prior: 2,
      sensitivity: -1,
      falsePositive: Number.NaN,
      samples: -500,
      seed: 1e15,
    });
    expect(restored.mode).toBe("simulation");
    expect(restored.prior).toBe(1);
    expect(restored.sensitivity).toBe(0);
    expect(restored.falsePositive).toBe(0.2);
    expect(restored.samples).toBe(0);
    expect(restored.seed).toBe(SEED_MAX);

    const original = createInitialProbabilityState({
      mode: "simulation",
      prior: 0.01,
      sensitivity: 0.99,
      falsePositive: 0.05,
      samples: 500,
      seed: 42,
    });
    const roundTripped = createInitialProbabilityState({
      ...createInitialProbabilityState({}),
      ...JSON.parse(JSON.stringify(original)),
    });
    expect(roundTripped).toEqual(original);
    expect(runSimulation(roundTripped)).toEqual(runSimulation(original));

    const brokenSeed = createInitialProbabilityState({ seed: "42" });
    expect(brokenSeed.seed).toBe(42);
  });

  it("evaluates Bayes and simulation conditions, gating simulation-only verbs", () => {
    const initial = createInitialProbabilityState({
      mode: "bayes",
      prior: 0.1,
      sensitivity: 0.9,
      falsePositive: 0.2,
      samples: 0,
      seed: 42,
    });
    expect(evaluateProbabilityCondition(initial, "mode_is:bayes&&posterior_near:0.167,0.01")).toBe(false);

    const rare = createInitialProbabilityState({
      mode: "bayes",
      prior: 0.01,
      sensitivity: 0.99,
      falsePositive: 0.05,
    });
    expect(
      evaluateProbabilityCondition(
        rare,
        "mode_is:bayes&&prior_near:0.01,0.005&&sensitivity_near:0.99,0.01&&false_positive_near:0.05,0.01&&posterior_near:0.167,0.01",
      ),
    ).toBe(true);
    expect(evaluateProbabilityCondition(rare, "positive_rate_near:0.0594,0.005")).toBe(true);
    expect(evaluateProbabilityCondition(rare, "posterior_gte:0.5")).toBe(false);
    expect(evaluateProbabilityCondition(rare, "posterior_lte:0.2")).toBe(true);
    // Simulation-only observed atoms stay false in Bayes mode.
    expect(evaluateProbabilityCondition(rare, "observed_positive_rate_near:0.059,0.015")).toBe(false);
    expect(evaluateProbabilityCondition(rare, "observed_posterior_near:0.167,0.05")).toBe(false);

    const sim = createInitialProbabilityState({
      mode: "simulation",
      prior: 0.01,
      sensitivity: 0.99,
      falsePositive: 0.05,
      samples: 500,
      seed: 42,
    });
    expect(
      evaluateProbabilityCondition(
        sim,
        "mode_is:simulation&&samples_gte:500&&observed_positive_rate_near:0.059,0.015",
      ),
    ).toBe(true);
    expect(evaluateProbabilityCondition(sim, "samples_lte:1000")).toBe(true);
    expect(evaluateProbabilityCondition(sim, "samples_lte:100")).toBe(false);
    expect(evaluateProbabilityCondition(sim, "observed_posterior_near:0.167,0.05")).toBe(true);
    expect(evaluateProbabilityCondition(sim, "posterior_near:0.167,0.01")).toBe(true);
    // Bayes atoms remain valid in simulation mode; mode_is alone distinguishes mode.
    expect(evaluateProbabilityCondition(sim, "not_a_verb:1")).toBe(false);
  });
});
