import { describe, it, expect } from "vitest";
import {
  computeGeneticsDerived,
  computePunnett,
  createInitialGeneticsState,
  describeGeneticsState,
  evaluateGeneticsCondition,
  runGeneticsSimulation,
  type GeneticsLabState,
} from "../../src/labs/genetics/genetics-logic.ts";

function state(overrides: Partial<GeneticsLabState> = {}): GeneticsLabState {
  return { ...createInitialGeneticsState({}), ...overrides };
}

describe("genetics state and Punnett crosses", () => {
  it("initializes a valid default cross with clamped fields", () => {
    const initial = createInitialGeneticsState({});
    expect(initial).toMatchObject({
      mode: "punnett",
      parent1: "AA",
      parent2: "AA",
      inheritanceMode: "autosomal_recessive",
      offspringCount: 100,
      seed: 42,
    });
    const derived = computeGeneticsDerived(initial);
    expect(derived.punnett.cells).toEqual(["AA", "AA", "AA", "AA"]);
    expect(derived.punnettComplete).toBe(true);
    expect(derived.genotypeCounts).toEqual({ AA: 4, Aa: 0, aa: 0 });
  });

  it("computes the monohybrid Aa x Aa 1:2:1 genotype and 3:1 phenotype ratio", () => {
    const punnett = computePunnett("Aa", "Aa");
    expect(punnett.cells).toHaveLength(4);
    expect(punnett.cells.filter((cell) => cell === "AA")).toHaveLength(1);
    expect(punnett.cells.filter((cell) => cell === "Aa")).toHaveLength(2);
    expect(punnett.cells.filter((cell) => cell === "aa")).toHaveLength(1);
    expect(punnett.counts).toEqual({ AA: 1, Aa: 2, aa: 1 });

    const derived = computeGeneticsDerived(
      createInitialGeneticsState({
        parent1: "Aa",
        parent2: "Aa",
        inheritanceMode: "autosomal_recessive",
      }),
    );
    expect(derived.dominantCount).toBe(3);
    expect(derived.recessiveCount).toBe(1);
    expect(derived.phenotypeRatio).toBeCloseTo(3);
    expect(derived.carrierProbability).toBeCloseTo(2 / 3);
    expect(derived.affectedProbability).toBeCloseTo(0.25);
  });

  it("computes other crosses accurately", () => {
    const allCarriers = computeGeneticsDerived(
      createInitialGeneticsState({ parent1: "AA", parent2: "aa" }),
    );
    expect(allCarriers.punnett.cells).toEqual(["Aa", "Aa", "Aa", "Aa"]);
    expect(allCarriers.phenotypeRatio).toBeNull();
    expect(allCarriers.carrierProbability).toBeCloseTo(1);

    const halfCarriers = computeGeneticsDerived(
      createInitialGeneticsState({ parent1: "AA", parent2: "Aa" }),
    );
    expect(halfCarriers.phenotypeRatio).toBeNull();
    expect(halfCarriers.carrierProbability).toBeCloseTo(0.5);

    const testCross = computeGeneticsDerived(
      createInitialGeneticsState({ parent1: "Aa", parent2: "aa" }),
    );
    expect(testCross.phenotypeRatio).toBeCloseTo(1);
    expect(testCross.carrierProbability).toBeCloseTo(1);
    expect(testCross.affectedProbability).toBeCloseTo(0.5);
  });

  it("normalizes genotype casing and sanitizes restore snapshots and bounds", () => {
    const restored = createInitialGeneticsState({
      mode: "pedigree",
      parent1: "aA",
      parent2: "aa",
      inheritanceMode: "autosomal_dominant",
      offspringCount: 999999,
      seed: -5,
    });
    expect(restored).toMatchObject({
      mode: "pedigree",
      parent1: "Aa",
      parent2: "aa",
      inheritanceMode: "autosomal_dominant",
    });
    expect(restored.offspringCount).toBe(1000);
    expect(restored.seed).toBe(0);
    const clamped = createInitialGeneticsState({
      parent1: "XX",
      parent2: 42,
      offspringCount: -10,
      seed: 9e99,
      mode: "nope",
      inheritanceMode: "x_linked",
    });
    expect(clamped.parent1).toBe("AA");
    expect(clamped.parent2).toBe("AA");
    expect(clamped.offspringCount).toBe(0);
    expect(clamped.seed).toBe(2_147_483_647);
    expect(clamped.mode).toBe("punnett");
    expect(clamped.inheritanceMode).toBe("autosomal_recessive");
  });
});

describe("deterministic offspring simulation", () => {
  it("reproduces the same result for the same seed and changes with seed or sample count", () => {
    const params = {
      parent1: "Aa" as const,
      parent2: "Aa" as const,
      inheritanceMode: "autosomal_recessive" as const,
      offspringCount: 200,
      seed: 7,
    };
    const first = runGeneticsSimulation(params);
    const second = runGeneticsSimulation(params);
    expect(first).toEqual(second);
    expect(first.offspringCount).toBe(200);
    expect(first.affectedCount).toBeGreaterThan(0);
    expect(first.affectedCount).toBeLessThan(200);
    expect(first.unaffectedCount).toBe(200 - first.affectedCount);
    expect(first.observedAffectedRate).toBeCloseTo(first.affectedCount / 200);
    expect(first.theoreticalAffectedProbability).toBeCloseTo(0.25);
    const differentSeed = runGeneticsSimulation({ ...params, seed: 8 });
    expect(differentSeed.seed).toBe(8);
    expect(differentSeed.affectedCount).not.toBe(first.affectedCount);
    const zero = runGeneticsSimulation({ ...params, offspringCount: 0 });
    expect(zero.affectedCount).toBe(0);
    expect(zero.observedAffectedRate).toBe(0);
  });

  it("respects the selected inheritance model when labeling affected offspring", () => {
    const recessive = computeGeneticsDerived(
      createInitialGeneticsState({
        parent1: "Aa",
        parent2: "Aa",
        inheritanceMode: "autosomal_recessive",
        offspringCount: 400,
        seed: 11,
      }),
    );
    const dominant = computeGeneticsDerived(
      createInitialGeneticsState({
        parent1: "Aa",
        parent2: "Aa",
        inheritanceMode: "autosomal_dominant",
        offspringCount: 400,
        seed: 11,
      }),
    );
    expect(recessive.simulation.theoreticalAffectedProbability).toBeCloseTo(0.25);
    expect(dominant.simulation.theoreticalAffectedProbability).toBeCloseTo(0.75);
    expect(dominant.carrierProbability).toBe(0);
    expect(recessive.simulation.affectedCount).not.toBe(dominant.simulation.affectedCount);
  });
});

describe("genetics condition evaluation", () => {
  it("evaluates Punnett mastery conditions for Aa x Aa recessive cross", () => {
    const target = state({
      parent1: "Aa",
      parent2: "Aa",
      inheritanceMode: "autosomal_recessive",
    });
    expect(
      evaluateGeneticsCondition(
        target,
        "mode_is:punnett && parent1_is:Aa && parent2_is:Aa && punnett_complete && phenotype_ratio_near:3,0.1 && carrier_probability_near:0.667,0.01",
      ),
    ).toBe(true);
    expect(evaluateGeneticsCondition(target, "inheritance_mode_is:autosomal_recessive")).toBe(true);
    expect(evaluateGeneticsCondition(target, "inheritance_mode_is:autosomal_dominant")).toBe(false);
    expect(evaluateGeneticsCondition(target, "parent1_is:AA")).toBe(false);
    expect(evaluateGeneticsCondition(target, "parent2_is:aa")).toBe(false);
    expect(evaluateGeneticsCondition(target, "phenotype_ratio_near:1,0.1")).toBe(false);
    expect(evaluateGeneticsCondition(target, "carrier_probability_near:0.5,0.01")).toBe(false);
    expect(evaluateGeneticsCondition(target, "unknown_verb:3")).toBe(false);
    expect(evaluateGeneticsCondition(target, "")).toBe(false);
  });

  it("evaluates affected_count_gte from deterministic simulation bounds", () => {
    const target = state({
      parent1: "Aa",
      parent2: "Aa",
      inheritanceMode: "autosomal_recessive",
      offspringCount: 100,
      seed: 42,
    });
    const affected = computeGeneticsDerived(target).simulation.affectedCount;
    expect(evaluateGeneticsCondition(target, "affected_count_gte:0")).toBe(true);
    expect(evaluateGeneticsCondition(target, `affected_count_gte:${affected}`)).toBe(true);
    expect(evaluateGeneticsCondition(target, `affected_count_gte:${affected + 1}`)).toBe(false);
    expect(evaluateGeneticsCondition(target, "affected_count_gte:not-a-number")).toBe(false);
  });

  it("identifies inheritance mode in pedigree mode and scopes Punnett verbs", () => {
    const pedigree = state({ mode: "pedigree", inheritanceMode: "autosomal_dominant" });
    expect(evaluateGeneticsCondition(pedigree, "mode_is:pedigree")).toBe(true);
    expect(evaluateGeneticsCondition(pedigree, "inheritance_mode_is:autosomal_recessive")).toBe(false);
    expect(evaluateGeneticsCondition(pedigree, "inheritance_mode_is:autosomal_dominant")).toBe(true);
    expect(evaluateGeneticsCondition(pedigree, "punnett_complete")).toBe(false);
    expect(evaluateGeneticsCondition(pedigree, "parent1_is:AA")).toBe(false);
    expect(evaluateGeneticsCondition(pedigree, "phenotype_ratio_near:3,0.1")).toBe(false);
    expect(evaluateGeneticsCondition(pedigree, "carrier_probability_near:0.667,0.01")).toBe(false);
    expect(evaluateGeneticsCondition(pedigree, "affected_count_gte:0")).toBe(false);

    const corrected = { ...pedigree, inheritanceMode: "autosomal_recessive" as const };
    expect(
      evaluateGeneticsCondition(
        corrected,
        "mode_is:pedigree && inheritance_mode_is:autosomal_recessive",
      ),
    ).toBe(true);
    expect(
      evaluateGeneticsCondition(
        corrected,
        "mode_is:punnett || inheritance_mode_is:autosomal_recessive",
      ),
    ).toBe(true);
  });

  it("describes both modes for summaries and AI context", () => {
    const punnettText = describeGeneticsState(
      state({ parent1: "Aa", parent2: "Aa", inheritanceMode: "autosomal_recessive" }),
    );
    expect(punnettText).toContain("3:1");
    expect(punnettText).toContain("0.667");
    const pedigreeText = describeGeneticsState(
      state({ mode: "pedigree", inheritanceMode: "autosomal_recessive" }),
    );
    expect(pedigreeText).toContain("autosomal recessive");
    expect(pedigreeText).toContain("consistent");
  });
});
