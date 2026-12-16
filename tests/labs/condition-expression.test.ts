import { describe, expect, it } from "vitest";
import {
  evaluateConditionExpression,
  parseConditionExpression,
  splitConditionAtoms,
} from "../../src/labs/condition-expression.ts";

function evalAtoms(truthy: string[]) {
  const set = new Set(truthy);
  return (atom: string) => set.has(atom);
}

describe("shared condition expression parser", () => {
  it("evaluates && and || with && binding tighter than ||", () => {
    // A || B && C must parse as A || (B && C).
    const expr = "a||b&&c";
    expect(evaluateConditionExpression(expr, evalAtoms(["a", "b", "c"]))).toBe(true);
    expect(evaluateConditionExpression(expr, evalAtoms(["a"]))).toBe(true);
    expect(evaluateConditionExpression(expr, evalAtoms(["c"]))).toBe(false);
    expect(evaluateConditionExpression(expr, evalAtoms(["b", "c"]))).toBe(true);
    expect(evaluateConditionExpression(expr, evalAtoms(["b"]))).toBe(false);
    expect(evaluateConditionExpression(expr, evalAtoms(["a", "c"]))).toBe(true);

    // A && B || C must parse as (A && B) || C.
    const andFirst = "a&&b||c";
    expect(evaluateConditionExpression(andFirst, evalAtoms(["c"]))).toBe(true);
    expect(evaluateConditionExpression(andFirst, evalAtoms(["a"]))).toBe(false);
    expect(evaluateConditionExpression(andFirst, evalAtoms(["a", "b"]))).toBe(true);
    expect(evaluateConditionExpression(andFirst, evalAtoms(["a", "c"]))).toBe(true);

    // With parentheses, (A || B) && C requires C as well.
    const grouped = "(a||b)&&c";
    expect(evaluateConditionExpression(grouped, evalAtoms(["a", "c"]))).toBe(true);
    expect(evaluateConditionExpression(grouped, evalAtoms(["b", "c"]))).toBe(true);
    expect(evaluateConditionExpression(grouped, evalAtoms(["a"]))).toBe(false);
    expect(evaluateConditionExpression(grouped, evalAtoms(["b"]))).toBe(false);
  });

  it("keeps colon arguments, commas, negatives, spaces, pipes, and equals intact", () => {
    const atoms = [
      "molarity_near:0.100,0.003",
      "ph_near:-1,0.05",
      "stdout_contains:15 10",
      "var_equals:score=15",
      "triad_quality:major|minor",
      "angle_between:120,165",
    ];
    for (const atom of atoms) {
      const parsed = parseConditionExpression(atom);
      expect(parsed.errors).toEqual([]);
      expect(parsed.atoms).toEqual([atom]);
      expect(evaluateConditionExpression(atom, (a) => a === atom)).toBe(true);
      expect(evaluateConditionExpression(atom, () => false)).toBe(false);
    }
  });

  it("handles nested grouping and surrounding whitespace", () => {
    const expr = "  ( ( a && (b || c) ) || d ) && e ";
    expect(evaluateConditionExpression(expr, evalAtoms(["a", "c", "e"]))).toBe(true);
    expect(evaluateConditionExpression(expr, evalAtoms(["a", "b", "e"]))).toBe(true);
    expect(evaluateConditionExpression(expr, evalAtoms(["d", "e"]))).toBe(true);
    expect(evaluateConditionExpression(expr, evalAtoms(["a", "b"]))).toBe(false);
    expect(evaluateConditionExpression(expr, evalAtoms(["e"]))).toBe(false);
  });

  it("rejects malformed expressions instead of throwing", () => {
    for (const bad of ["", "   ", "a&&", "||a", "a&&||b", "(a", "a)", "()", "a b", "(a))"]) {
      const parsed = parseConditionExpression(bad);
      expect(parsed.ast, bad).toBeNull();
      expect(parsed.errors.length, bad).toBeGreaterThan(0);
      expect(evaluateConditionExpression(bad, () => true), bad).toBe(false);
    }
    const dangling = parseConditionExpression("a&&");
    expect(dangling.errors.length).toBeGreaterThan(0);
  });

  it("splits atoms for validation and reporting without dropping grouping leaves", () => {
    expect(splitConditionAtoms("(a_gte:1&&b_lte:2)||c_is:x")).toEqual([
      "a_gte:1",
      "b_lte:2",
      "c_is:x",
    ]);
    expect(splitConditionAtoms("  ")).toEqual([]);
  });
});
