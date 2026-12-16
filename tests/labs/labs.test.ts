import { describe, it, expect } from "vitest";
import { evaluatePhysicsCondition } from "../../src/labs/physics-motion/physics-conditions.ts";
import { runLocalPythonFallback } from "../../src/labs/python-trace/fallback-tracer.ts";
import { evaluatePythonCondition } from "../../src/labs/python-trace/trace-types.ts";
import { evaluateMathCondition } from "../../src/labs/visual-math/math-conditions.ts";
import { SEED_TOPICS } from "../../src/curriculum/seed/topics.ts";

describe("Python Trace, Visual Math & Physics Labs", () => {
  it("traces list aliasing a = [1, 2]; b = a; b.append(3) with shared heap ID", () => {
    const code = `a = [1, 2]\nb = a\nb.append(3)\nprint(a)`;
    const res = runLocalPythonFallback(code);
    expect(res.error).toBeNull();
    expect(res.steps.length).toBe(4);

    // Step 2: b = a -> both share the exact same heap object ID
    const step2 = res.steps[1];
    expect(step2.locals.a).toBeDefined();
    expect(step2.locals.a).toBe(step2.locals.b);
    expect(evaluatePythonCondition(step2, "aliased_same_heap:a,b")).toBe(true);

    // Step 3: b.append(3) -> both a and b show length 3 and [1, 2, 3]
    const step3 = res.steps[2];
    expect(evaluatePythonCondition(step3, "aliased_same_heap:a,b&&var_len:a=3")).toBe(true);
    expect(step3.heap[step3.locals.a]?.repr).toBe("[1, 2, 3]");

    // Step 4: print(a) -> stdout contains [1, 2, 3]
    const step4 = res.steps[3];
    expect(evaluatePythonCondition(step4, "stdout_contains:[1, 2, 3]")).toBe(true);
  });

  it("evaluates Visual Math conditions accurately", () => {
    expect(
      evaluateMathCondition(
        { mode: "circle-slice", slices: 32, radius: 3, slope: 1, intercept: 0, angleDeg: 45, curveA: 1, pointX: 1, rectangles: 8 },
        "slices_gte:32",
      ),
    ).toBe(true);

    expect(
      evaluateMathCondition(
        { mode: "linear-slope", slices: 8, radius: 3, slope: -1.5, intercept: 2.5, angleDeg: 45, curveA: 1, pointX: 1, rectangles: 8 },
        "slope_lte:-1&&intercept_gte:2",
      ),
    ).toBe(true);

    expect(
      evaluateMathCondition(
        { mode: "unit-circle", slices: 8, radius: 3, slope: 1, intercept: 0, angleDeg: 135, curveA: 1, pointX: 1, rectangles: 8 },
        "angle_between:120,165",
      ),
    ).toBe(true);
  });

  it("traces slicing, conditional if inside for-loops, and .copy() isolation", () => {
    const sliceCode = `a = [1, 2, 3]\nb = a[:]\nb[0] = 99\nprint(a, b)`;
    const sliceRes = runLocalPythonFallback(sliceCode);
    expect(sliceRes.error).toBeNull();
    const lastSliceStep = sliceRes.steps[sliceRes.steps.length - 1];
    expect(
      evaluatePythonCondition(
        lastSliceStep,
        "distinct_heap:a,b&&var_equals:a=[1, 2, 3]&&var_equals:b=[99, 2, 3]",
      ),
    ).toBe(true);

    const filterCode = `kept = []\nfor n in [2, 7, 4, 9]:\n    if n >= 5:\n        kept.append(n)\nprint(kept)`;
    const filterRes = runLocalPythonFallback(filterCode);
    expect(filterRes.error).toBeNull();
    const lastFilterStep = filterRes.steps[filterRes.steps.length - 1];
    expect(evaluatePythonCondition(lastFilterStep, "var_equals:kept=[7, 9]&&stdout_contains:[7, 9]")).toBe(
      true,
    );

    const rangeCode = `total = 0\nfor n in range(4):\n  total += n\nprint(total)`;
    const rangeRes = runLocalPythonFallback(rangeCode);
    expect(rangeRes.error).toBeNull();
    const finalRangeStep = rangeRes.steps[rangeRes.steps.length - 1];
    expect(finalRangeStep.stdout).toContain("6");
  });

  it("supports OR conditions with AND precedence, whitespace-normalized reprs, and aliasing mastery", () => {
    const code = `a = [1, 2]\nb = a\nb.append(3)\nprint(a)`;
    const res = runLocalPythonFallback(code);
    const aliasStepBeforeAppend = res.steps[1];
    const aliasStepAfterAppend = res.steps[2];

    const aliasingTopic = SEED_TOPICS.find((topic) => topic.id === "py.vars.aliasing");
    expect(aliasingTopic?.assessmentCondition).toBe(
      "(aliased_same_heap:a,b&&var_len:a=3)||distinct_heap:a,b",
    );
    expect(
      evaluatePythonCondition(aliasStepAfterAppend, aliasingTopic!.assessmentCondition),
    ).toBe(true);
    // A || B && C must parse as A || (B && C)
    expect(
      evaluatePythonCondition(
        aliasStepBeforeAppend,
        "aliased_same_heap:a,b||var_len:a=99&&var_len:a=99",
      ),
    ).toBe(true);
    // Whitespace differences inside Python list/dict reprs should not fail matches
    expect(evaluatePythonCondition(aliasStepAfterAppend, "var_equals:a=[1,2,3]")).toBe(true);
    const dictStep = {
      stepIndex: 1,
      lineNumber: 2,
      locals: { d: "heap_1" },
      heap: {
        heap_1: { id: "heap_1", type: "dict", repr: "{'x': 1, 'y': 2}", refs: [] },
      },
      stdout: "",
    };
    expect(evaluatePythonCondition(dictStep, "var_equals:d={'x':1,'y':2}")).toBe(true);

    const sliceRes = runLocalPythonFallback(`a = [1, 2, 3]\nb = a[:]\nb[0] = 99`);
    const distinctStep = sliceRes.steps[sliceRes.steps.length - 1];
    expect(evaluatePythonCondition(distinctStep, aliasingTopic!.assessmentCondition)).toBe(true);
  });

  it("evaluates Physics Motion conditions for projectile, pendulum, and waves", () => {
    expect(
      evaluatePhysicsCondition(
        {
          mode: "projectile",
          speed: 30,
          angleDeg: 45,
          gravity: 9.8,
          lengthM: 1.5,
          releaseDeg: 35,
          freq1: 1,
          freq2: 1,
          phaseDeg: 0,
          simTime: 0.5,
        },
        "angle_near:45,4&&range_gte:70",
      ),
    ).toBe(true);

    expect(
      evaluatePhysicsCondition(
        {
          mode: "pendulum",
          speed: 25,
          angleDeg: 45,
          gravity: 9.8,
          lengthM: 2.8,
          releaseDeg: 30,
          freq1: 1,
          freq2: 1,
          phaseDeg: 0,
          simTime: 1,
        },
        "length_gte:2.5&&period_gte:3.1",
      ),
    ).toBe(true);

    expect(
      evaluatePhysicsCondition(
        {
          mode: "waves",
          speed: 25,
          angleDeg: 45,
          gravity: 9.8,
          lengthM: 1.5,
          releaseDeg: 30,
          freq1: 1.0,
          freq2: 1.0,
          phaseDeg: 180,
          simTime: 0.2,
        },
        "freq_match&&phase_near:180,15",
      ),
    ).toBe(true);
  });
});
