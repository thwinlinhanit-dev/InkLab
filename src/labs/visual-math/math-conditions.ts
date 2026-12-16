import { evaluateConditionExpression } from "../condition-expression.ts";

export type VisualMathMode = "circle-slice" | "linear-slope" | "unit-circle" | "calculus";

export interface VisualMathState {
  mode: VisualMathMode;
  slices: number;
  radius: number;
  slope: number;
  intercept: number;
  angleDeg: number;
  /** Calculus: f(x) = curveA * x^2 */
  curveA: number;
  pointX: number;
  rectangles: number;
}

export const CALCULUS_X_MAX = 2;
export const CALCULUS_X_MIN = 0;

export function calcFunction(state: Pick<VisualMathState, "curveA">, x: number): number {
  return state.curveA * x * x;
}

export function calcDerivative(state: Pick<VisualMathState, "curveA">, x: number): number {
  return 2 * state.curveA * x;
}

/**
 * Right-endpoint Riemann sum for f(x) = curveA * x^2 on [0, 2].
 * Closed form: curveA * (8/3). The approximation error shrinks as O(1/n).
 */
export function calcRiemannSum(state: Pick<VisualMathState, "curveA" | "rectangles">): number {
  const n = Math.max(1, Math.round(state.rectangles));
  const dx = (CALCULUS_X_MAX - CALCULUS_X_MIN) / n;
  let sum = 0;
  for (let i = 1; i <= n; i += 1) {
    const x = CALCULUS_X_MIN + i * dx;
    sum += calcFunction(state, x) * dx;
  }
  return sum;
}

export function calcExactIntegral(state: Pick<VisualMathState, "curveA">): number {
  return (state.curveA * (CALCULUS_X_MAX ** 3 - CALCULUS_X_MIN ** 3)) / 3;
}

function evalSingleMathCondition(state: VisualMathState, cond: string): boolean {
  const t = cond.trim();

  if (t.startsWith("mode_is:")) {
    return state.mode === t.slice("mode_is:".length).trim();
  }
  if (t.startsWith("slices_gte:")) {
    return state.slices >= Number(t.slice("slices_gte:".length));
  }
  if (t.startsWith("radius_gte:")) {
    return state.radius >= Number(t.slice("radius_gte:".length));
  }
  if (t.startsWith("slope_lte:")) {
    return state.slope <= Number(t.slice("slope_lte:".length));
  }
  if (t.startsWith("slope_gte:")) {
    return state.slope >= Number(t.slice("slope_gte:".length));
  }
  if (t.startsWith("intercept_gte:")) {
    return state.intercept >= Number(t.slice("intercept_gte:".length));
  }
  if (t.startsWith("intercept_lte:")) {
    return state.intercept <= Number(t.slice("intercept_lte:".length));
  }
  if (t.startsWith("angle_between:")) {
    const [minStr, maxStr] = t.slice("angle_between:".length).split(",");
    const min = Number(minStr);
    const max = Number(maxStr);
    return state.angleDeg >= min && state.angleDeg <= max;
  }
  if (t.startsWith("point_near:")) {
    const [target, tol] = t.slice("point_near:".length).split(",").map(Number);
    return Math.abs(state.pointX - target) <= (Number.isNaN(tol) ? 0.1 : tol);
  }
  if (t.startsWith("rectangles_gte:")) {
    return state.rectangles >= Number(t.slice("rectangles_gte:".length));
  }
  if (t.startsWith("rectangles_lte:")) {
    return state.rectangles <= Number(t.slice("rectangles_lte:".length));
  }
  if (t.startsWith("tangent_slope_gte:")) {
    return calcDerivative(state, state.pointX) >= Number(t.slice("tangent_slope_gte:".length));
  }
  if (t.startsWith("tangent_slope_lte:")) {
    return calcDerivative(state, state.pointX) <= Number(t.slice("tangent_slope_lte:".length));
  }
  if (t.startsWith("curve_a_gte:")) {
    return state.curveA >= Number(t.slice("curve_a_gte:".length));
  }
  if (t.startsWith("curve_a_lte:")) {
    return state.curveA <= Number(t.slice("curve_a_lte:".length));
  }
  if (t.startsWith("integral_error_lte:")) {
    const exact = calcExactIntegral(state);
    const approx = calcRiemannSum(state);
    return Math.abs(approx - exact) <= Number(t.slice("integral_error_lte:".length));
  }

  return false;
}

export function evaluateMathCondition(state: VisualMathState, condition: string): boolean {
  return evaluateConditionExpression(condition, (atom) => evalSingleMathCondition(state, atom));
}
