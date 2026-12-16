import { describe, it, expect } from "vitest";
import {
  composeMatrices,
  computeEigenDirections,
  computeLinearAlgebraDerived,
  createInitialLinearAlgebraState,
  describeLinearAlgebraState,
  evaluateLinearAlgebraCondition,
  multiplyMatrices,
  type LinearAlgebraState,
} from "../../src/labs/linear-algebra/linear-algebra-logic.ts";

function state(overrides: Partial<LinearAlgebraState> = {}): LinearAlgebraState {
  return { ...createInitialLinearAlgebraState({}), ...overrides };
}

describe("linear algebra state", () => {
  it("initializes the identity transform by default and composes with a default rotation", () => {
    const initial = createInitialLinearAlgebraState({});
    expect(initial).toMatchObject({ mode: "transform", m00: 1, m01: 0, m10: 0, m11: 1, order: "MN" });
    expect(initial.n00).toBe(0);
    expect(initial.n01).toBe(-1);
    expect(initial.n10).toBe(1);
    expect(initial.n11).toBe(0);
    const derived = computeLinearAlgebraDerived(initial);
    expect(derived.determinant).toBe(1);
    expect(derived.trace).toBe(2);
    expect(derived.unitSquareArea).toBe(1);
    expect(derived.basisIndependent).toBe(true);
    expect(derived.eigenReal).toBe(true);
    expect(derived.eigenvalues).toEqual([1, 1]);
  });

  it("clamps and sanitizes malicious or malformed config and restore snapshots", () => {
    const restored = createInitialLinearAlgebraState({
      mode: "bogus",
      m00: 999,
      m01: "not a number",
      m10: -999,
      m11: Number.NaN,
      n00: Infinity,
      n01: -10,
      n10: 10,
      n11: "2",
      order: "XX",
    });
    expect(restored.mode).toBe("transform");
    expect(restored.m00).toBe(4);
    expect(restored.m01).toBe(0);
    expect(restored.m10).toBe(-4);
    expect(restored.m11).toBe(1);
    expect(restored.n00).toBe(0);
    expect(restored.n01).toBe(-4);
    expect(restored.n10).toBe(4);
    expect(restored.n11).toBe(0);
    expect(restored.order).toBe("MN");
    expect(createInitialLinearAlgebraState({ mode: "compose", order: "NM" })).toMatchObject({
      mode: "compose",
      order: "NM",
    });
  });
});

describe("linear algebra derived geometry", () => {
  it("models a shear as area-preserving and basis-independent with a fixed axis", () => {
    const shear = state({ m00: 1, m01: 1, m10: 0, m11: 1 });
    const derived = computeLinearAlgebraDerived(shear);
    expect(derived.determinant).toBeCloseTo(1);
    expect(derived.trace).toBeCloseTo(2);
    expect(derived.unitSquareArea).toBeCloseTo(1);
    expect(derived.basisIndependent).toBe(true);
    expect(derived.eigenReal).toBe(true);
    expect(derived.eigenvalues.map((value) => Number(value.toFixed(5)))).toEqual([1, 1]);
    const directions = computeEigenDirections({ m00: 1, m01: 1, m10: 0, m11: 1 });
    expect(directions).toHaveLength(1);
    expect(directions[0].eigenvalue).toBeCloseTo(1);
    expect(Math.abs(directions[0].x)).toBeCloseTo(1);
    expect(Math.abs(directions[0].y)).toBeCloseTo(0);
  });

  it("marks a 90-degree rotation as having complex eigenvalues and no real eigendirections", () => {
    const rotation = state({ m00: 0, m01: -1, m10: 1, m11: 0 });
    const derived = computeLinearAlgebraDerived(rotation);
    expect(derived.determinant).toBeCloseTo(1);
    expect(derived.trace).toBeCloseTo(0);
    expect(derived.unitSquareArea).toBeCloseTo(1);
    expect(derived.basisIndependent).toBe(true);
    expect(derived.eigenReal).toBe(false);
    expect(derived.eigenvalues).toEqual([]);
    expect(computeEigenDirections({ m00: 0, m01: -1, m10: 1, m11: 0 })).toEqual([]);
  });

  it("handles reflections, singular collapse, and negative determinants", () => {
    const reflection = state({ m00: 1, m01: 0, m10: 0, m11: -1 });
    const reflected = computeLinearAlgebraDerived(reflection);
    expect(reflected.determinant).toBeCloseTo(-1);
    expect(reflected.unitSquareArea).toBeCloseTo(1);
    expect(reflected.basisIndependent).toBe(true);
    expect(reflected.eigenReal).toBe(true);
    const directions = computeEigenDirections({ m00: 1, m01: 0, m10: 0, m11: -1 });
    expect(directions.map((item) => Number(item.eigenvalue.toFixed(4))).sort()).toEqual([-1, 1]);

    const singular = state({ m00: 1, m01: 2, m10: 2, m11: 4 });
    const collapsed = computeLinearAlgebraDerived(singular);
    expect(collapsed.determinant).toBeCloseTo(0);
    expect(collapsed.unitSquareArea).toBeCloseTo(0);
    expect(collapsed.basisIndependent).toBe(false);
  });

  it("multiplies and composes matrices respecting order semantics", () => {
    const m = { m00: 1, m01: 1, m10: 0, m11: 1 };
    const n = { m00: 2, m01: 0, m10: 0, m11: 3 };
    expect(multiplyMatrices(m, n)).toEqual({ m00: 2, m01: 3, m10: 0, m11: 3 });
    const mn = composeMatrices({ ...m, ...{ n00: 2, n01: 0, n10: 0, n11: 3 }, order: "MN" });
    const nm = composeMatrices({ ...m, n00: 2, n01: 0, n10: 0, n11: 3, order: "NM" });
    expect(mn).toEqual({ m00: 2, m01: 3, m10: 0, m11: 3 });
    expect(nm).toEqual({ m00: 2, m01: 2, m10: 0, m11: 3 });
    expect(mn).not.toEqual(nm);
  });
});

describe("linear algebra condition evaluation", () => {
  it("evaluates matrix entry, determinant, trace, and area near conditions with tolerances", () => {
    const shear = state({ m00: 1, m01: 1, m10: 0, m11: 1 });
    expect(
      evaluateLinearAlgebraCondition(
        shear,
        "m00_near:1,0.05 && m01_near:1,0.05 && m10_near:0,0.05 && m11_near:1,0.05 && determinant_near:1,0.05",
      ),
    ).toBe(true);
    expect(evaluateLinearAlgebraCondition(shear, "trace_near:2,0.05")).toBe(true);
    expect(evaluateLinearAlgebraCondition(shear, "unit_square_area_near:1,0.05")).toBe(true);
    expect(evaluateLinearAlgebraCondition(shear, "m01_near:0,0.05")).toBe(false);
    expect(evaluateLinearAlgebraCondition(shear, "determinant_near:2,0.05")).toBe(false);
    expect(evaluateLinearAlgebraCondition(shear, "m00_near:not-a-number")).toBe(false);
    expect(evaluateLinearAlgebraCondition(shear, "unknown_verb:1")).toBe(false);
    expect(evaluateLinearAlgebraCondition(shear, "")).toBe(false);
  });

  it("evaluates basis independence and real-eigenvalue predicates", () => {
    const rotation = state({ m00: 0, m01: -1, m10: 1, m11: 0 });
    const singular = state({ m00: 1, m01: 2, m10: 2, m11: 4 });
    expect(evaluateLinearAlgebraCondition(rotation, "basis_independent")).toBe(true);
    expect(evaluateLinearAlgebraCondition(rotation, "eigenvalue_real")).toBe(false);
    expect(evaluateLinearAlgebraCondition(singular, "basis_independent")).toBe(false);
    expect(evaluateLinearAlgebraCondition(state({ m00: 2, m01: 0, m10: 0, m11: 0.5 }), "eigenvalue_real")).toBe(true);
    expect(
      evaluateLinearAlgebraCondition(
        state({ m00: 2, m01: 0, m10: 0, m11: 0.5 }),
        "trace_near:2.5,0.05 && determinant_near:1,0.05 && eigenvalue_real",
      ),
    ).toBe(true);
  });

  it("scopes composition order checks to compose mode and supports boolean expressions", () => {
    const composeMN = state({ mode: "compose", order: "MN" });
    const composeNM = state({ mode: "compose", order: "NM" });
    const transformMN = state({ mode: "transform", order: "MN" });
    expect(evaluateLinearAlgebraCondition(composeMN, "composition_order_is:MN")).toBe(true);
    expect(evaluateLinearAlgebraCondition(composeMN, "composition_order_is:NM")).toBe(false);
    expect(evaluateLinearAlgebraCondition(composeNM, "composition_order_is:NM")).toBe(true);
    expect(evaluateLinearAlgebraCondition(transformMN, "composition_order_is:MN")).toBe(false);
    expect(evaluateLinearAlgebraCondition(composeMN, "mode_is:compose")).toBe(true);
    expect(evaluateLinearAlgebraCondition(transformMN, "mode_is:transform")).toBe(true);
    expect(
      evaluateLinearAlgebraCondition(
        composeMN,
        "(mode_is:compose && (composition_order_is:NM || composition_order_is:MN)) && determinant_near:1",
      ),
    ).toBe(true);
    expect(evaluateLinearAlgebraCondition(composeMN, "mode_is:transform || composition_order_is:MN")).toBe(true);
  });

  it("describes transform and composition states for summaries and AI context", () => {
    const transformText = describeLinearAlgebraState(state({ m00: 1, m01: 1, m10: 0, m11: 1 }));
    expect(transformText).toContain("det 1.000");
    expect(transformText).toContain("real eigenvalues");
    const composeText = describeLinearAlgebraState(state({ mode: "compose", order: "NM" }));
    expect(composeText).toContain("apply M first, then N");
    expect(composeText).toContain("product");
  });
});
