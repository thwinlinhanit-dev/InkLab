import { describe, expect, it } from "vitest";
import {
  computeChemistryDerived,
  computeDilution,
  computePh,
  computeTitration,
  createInitialChemistryState,
  evaluateChemistryCondition,
  phFromConcentration,
} from "../../src/labs/chemistry-bench/chemistry-logic.ts";

describe("Chemistry Bench logic", () => {
  it("creates defaults from config and computes dilution using C1V1 = C2V2", () => {
    const state = createInitialChemistryState({});
    expect(state.mode).toBe("dilution");
    expect(computeDilution(state)).toMatchObject({
      molarity: 0.5,
      dilutionFactor: 4,
      soluteMmol: 50,
    });

    const diluted = computeDilution({
      ...state,
      stockMolarity: 2,
      stockVolumeMl: 25,
      finalVolumeMl: 500,
    });
    expect(diluted.molarity).toBeCloseTo(0.1, 10);
    expect(diluted.dilutionFactor).toBeCloseTo(20, 10);
    expect(diluted.soluteMmol).toBeCloseTo(50, 10);
  });

  it("computes ideal strong-acid and strong-base pH from concentration", () => {
    expect(phFromConcentration("strong-acid", 0.1)).toBeCloseTo(1, 10);
    expect(phFromConcentration("strong-acid", 0.01)).toBeCloseTo(2, 10);
    expect(phFromConcentration("strong-base", 0.01)).toBeCloseTo(12, 10);
    expect(phFromConcentration("strong-base", 0.1)).toBeCloseTo(13, 10);
    // Clamps to the supported 0.001 M .. 1.0 M ideal model window.
    expect(phFromConcentration("strong-acid", 0.000001)).toBeCloseTo(3, 10);
    expect(phFromConcentration("strong-base", 5)).toBeCloseTo(14, 10);

    const acid = createInitialChemistryState({
      mode: "ph",
      solutionKind: "strong-acid",
      phMolarity: 0.01,
    });
    expect(computePh(acid).ph).toBeCloseTo(2, 10);

    const base = createInitialChemistryState({
      mode: "ph",
      solutionKind: "strong-base",
      phMolarity: 0.01,
    });
    expect(computePh(base).ph).toBeCloseTo(12, 10);
  });

  it("computes strong-acid / strong-base titration curve test vectors", () => {
    const baseState = createInitialChemistryState({
      mode: "titration",
      analyteMolarity: 0.1,
      analyteVolumeMl: 25,
      titrantMolarity: 0.1,
    });
    const cases: Array<[number, number, boolean]> = [
      [0, 1.0, false],
      [12.5, 1.4771, false],
      [24.99, 4.69897, false],
      [25, 7.0, true],
      [25.01, 9.30103, false],
      [40, 12.3631, false],
    ];
    for (const [volume, expectedPh, eq] of cases) {
      const result = computeTitration({ ...baseState, titrantVolumeMl: volume });
      expect(result.equivalencePointVolumeMl).toBeCloseTo(25, 10);
      expect(result.ph).toBeCloseTo(expectedPh, 2);
      expect(result.equivalenceReached).toBe(eq);
      // Acid side stays at/below neutral; base side stays at/above neutral.
      if (volume < 25) expect(result.ph).toBeLessThanOrEqual(7);
      if (volume > 25) expect(result.ph).toBeGreaterThanOrEqual(7);
    }
  });

  it("clamps out-of-range configs (including V2 < V1) and sanitizes stepCount", () => {
    const clamped = createInitialChemistryState({
      mode: "dilution",
      stockMolarity: 99,
      stockVolumeMl: 50,
      finalVolumeMl: 10,
      phMolarity: 0,
      analyteMolarity: -3,
      titrantMolarity: 5,
      titrantVolumeMl: 999,
      stepCount: 9_999_999,
    });
    expect(clamped.stockMolarity).toBe(5);
    expect(clamped.stockVolumeMl).toBe(50);
    expect(clamped.finalVolumeMl).toBe(50); // V2 >= V1
    expect(computeDilution(clamped).dilutionFactor).toBe(1);
    expect(clamped.phMolarity).toBe(0.001);
    expect(clamped.analyteMolarity).toBe(0.001);
    expect(clamped.titrantMolarity).toBe(1);
    expect(clamped.titrantVolumeMl).toBe(100);
    expect(clamped.stepCount).toBe(1_000_000);
    expect(computeDilution({ stockMolarity: 2, stockVolumeMl: 25, finalVolumeMl: 10 }).dilutionFactor).toBe(1);
  });

  it("scopes derived snapshot values and condition verbs to the active mode", () => {
    const dilution = createInitialChemistryState({
      mode: "dilution",
      stockMolarity: 2,
      stockVolumeMl: 25,
      finalVolumeMl: 500,
    });
    const dilutionDerived = computeChemistryDerived(dilution);
    expect(dilutionDerived.molarity).toBeCloseTo(0.1, 10);
    expect(dilutionDerived.dilutionFactor).toBeCloseTo(20, 10);
    expect(dilutionDerived.molesSolute).toBeCloseTo(50, 10);
    expect(dilutionDerived.ph).toBeUndefined();
    expect(dilutionDerived.equivalenceVolumeMl).toBeUndefined();
    expect(evaluateChemistryCondition(dilution, "dilution_factor_gte:20")).toBe(true);
    expect(evaluateChemistryCondition(dilution, "ph_near:1,0.1")).toBe(false);
    expect(evaluateChemistryCondition(dilution, "solution_kind_is:strong-acid")).toBe(false);
    expect(evaluateChemistryCondition(dilution, "titrant_volume_near:0,1")).toBe(false);
    expect(evaluateChemistryCondition(dilution, "equivalence_reached")).toBe(false);
    expect(dilution.stepCount).toBe(0);

    const ph = createInitialChemistryState({
      mode: "ph",
      solutionKind: "strong-base",
      phMolarity: 0.01,
    });
    expect(computeChemistryDerived(ph)).toMatchObject({ molarity: 0.01, ph: 12 });
    expect(computeChemistryDerived(ph).dilutionFactor).toBeUndefined();
    expect(evaluateChemistryCondition(ph, "molarity_near:0.01,0.001")).toBe(true);
    expect(evaluateChemistryCondition(ph, "solution_kind_is:strong-base")).toBe(true);
    expect(evaluateChemistryCondition(ph, "dilution_factor_gte:1")).toBe(false);
    expect(evaluateChemistryCondition(ph, "titrant_volume_near:0,1")).toBe(false);
    expect(evaluateChemistryCondition(ph, "equivalence_reached")).toBe(false);

    const titration = createInitialChemistryState({
      mode: "titration",
      analyteMolarity: 0.1,
      analyteVolumeMl: 25,
      titrantMolarity: 0.1,
      titrantVolumeMl: 25,
    });
    const titrationDerived = computeChemistryDerived(titration);
    expect(titrationDerived.molarity).toBe(0.1);
    expect(titrationDerived.ph).toBe(7);
    expect(titrationDerived.equivalenceVolumeMl).toBeCloseTo(25, 10);
    expect(titrationDerived.molesSolute).toBeCloseTo(2.5, 10);
    expect(evaluateChemistryCondition(titration, "molarity_near:0.1,0.001")).toBe(true);
    expect(evaluateChemistryCondition(titration, "titrant_volume_near:25,0.1")).toBe(true);
    expect(evaluateChemistryCondition(titration, "dilution_factor_gte:1")).toBe(false);
    expect(evaluateChemistryCondition(titration, "solution_kind_is:strong-acid")).toBe(true);
  });

  it("evaluates chemistry conditions with shared grammar and mode awareness", () => {
    const dilution = createInitialChemistryState({
      mode: "dilution",
      stockMolarity: 2,
      stockVolumeMl: 25,
      finalVolumeMl: 25,
    });
    expect(evaluateChemistryCondition(dilution, "molarity_near:0.100,0.003")).toBe(false);
    const readyDilution = { ...dilution, finalVolumeMl: 500 };
    expect(
      evaluateChemistryCondition(
        readyDilution,
        "mode_is:dilution&&molarity_near:0.100,0.003&&dilution_factor_gte:19",
      ),
    ).toBe(true);
    expect(evaluateChemistryCondition(readyDilution, "mode_is:ph||dilution_factor_gte:20")).toBe(true);

    const ph = createInitialChemistryState({
      mode: "ph",
      solutionKind: "strong-acid",
      phMolarity: 0.1,
    });
    expect(
      evaluateChemistryCondition(ph, "mode_is:ph&&solution_kind_is:strong-acid&&ph_near:2.00,0.05"),
    ).toBe(false);
    expect(
      evaluateChemistryCondition(
        { ...ph, phMolarity: 0.01 },
        "mode_is:ph&&solution_kind_is:strong-acid&&ph_near:2.00,0.05",
      ),
    ).toBe(true);
    const base = { ...ph, solutionKind: "strong-base" as const, phMolarity: 0.01 };
    expect(evaluateChemistryCondition(base, "solution_kind_is:strong-base&&ph_gte:11")).toBe(true);
    expect(evaluateChemistryCondition(base, "ph_lte:10")).toBe(false);
    expect(evaluateChemistryCondition(base, "equivalence_reached")).toBe(false);

    const titration = createInitialChemistryState({
      mode: "titration",
      analyteMolarity: 0.1,
      analyteVolumeMl: 25,
      titrantMolarity: 0.1,
      titrantVolumeMl: 25,
    });
    expect(
      evaluateChemistryCondition(
        titration,
        "mode_is:titration&&equivalence_reached&&ph_near:7.00,0.20",
      ),
    ).toBe(true);
    expect(evaluateChemistryCondition(titration, "titrant_volume_near:25,0.1")).toBe(true);
    expect(evaluateChemistryCondition(titration, "equivalence_reached&&ph_gte:8")).toBe(false);
    expect(
      evaluateChemistryCondition({ ...titration, titrantVolumeMl: 0 }, "equivalence_reached"),
    ).toBe(false);
    // Malformed / unknown conditions never satisfy mastery.
    expect(evaluateChemistryCondition(titration, "ph_near:banana")).toBe(false);
    expect(evaluateChemistryCondition(titration, "not_a_verb:1")).toBe(false);
  });
});
