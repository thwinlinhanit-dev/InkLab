import { evaluateConditionExpression } from "../condition-expression.ts";

export type LinearAlgebraMode = "transform" | "compose";
export type CompositionOrder = "MN" | "NM";

export interface LinearAlgebraState {
  mode: LinearAlgebraMode;
  /** Matrix M entries in row-major order: [[m00, m01], [m10, m11]]. */
  m00: number;
  m01: number;
  m10: number;
  m11: number;
  /** Second matrix N used in composition mode, row-major. */
  n00: number;
  n01: number;
  n10: number;
  n11: number;
  /** MN applies N first then M; NM applies M first then N. */
  order: CompositionOrder;
}

export interface Matrix2x2 {
  m00: number;
  m01: number;
  m10: number;
  m11: number;
}

export interface EigenDirection {
  eigenvalue: number;
  x: number;
  y: number;
}

export interface LinearAlgebraDerived {
  determinant: number;
  trace: number;
  unitSquareArea: number;
  basisIndependent: boolean;
  eigenReal: boolean;
  discriminant: number;
  eigenvalues: number[];
  composition: Matrix2x2;
  compositionOrder: CompositionOrder;
}

export const LINEAR_ALGEBRA_RANGES = {
  entry: { min: -4, max: 4, step: 0.25, numberStep: 0.05 },
} as const;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function finiteOr(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function normalizeEntry(value: unknown, fallback: number): number {
  return clamp(finiteOr(value, fallback), LINEAR_ALGEBRA_RANGES.entry.min, LINEAR_ALGEBRA_RANGES.entry.max);
}

export function createInitialLinearAlgebraState(cfg: Record<string, unknown>): LinearAlgebraState {
  return {
    mode: cfg.mode === "compose" ? "compose" : "transform",
    m00: normalizeEntry(cfg.m00, 1),
    m01: normalizeEntry(cfg.m01, 0),
    m10: normalizeEntry(cfg.m10, 0),
    m11: normalizeEntry(cfg.m11, 1),
    n00: normalizeEntry(cfg.n00, 0),
    n01: normalizeEntry(cfg.n01, -1),
    n10: normalizeEntry(cfg.n10, 1),
    n11: normalizeEntry(cfg.n11, 0),
    order: cfg.order === "NM" ? "NM" : "MN",
  };
}

function matrixOf(state: Pick<LinearAlgebraState, "m00" | "m01" | "m10" | "m11">): Matrix2x2 {
  return { m00: state.m00, m01: state.m01, m10: state.m10, m11: state.m11 };
}

/** Standard 2x2 matrix product a * b. */
export function multiplyMatrices(a: Matrix2x2, b: Matrix2x2): Matrix2x2 {
  return {
    m00: a.m00 * b.m00 + a.m01 * b.m10,
    m01: a.m00 * b.m01 + a.m01 * b.m11,
    m10: a.m10 * b.m00 + a.m11 * b.m10,
    m11: a.m10 * b.m01 + a.m11 * b.m11,
  };
}

/**
 * Composition matrix for the current order: MN means apply N first, then M
 * (matrix product M * N); NM means apply M first, then N (N * M).
 */
export function composeMatrices(
  state: Pick<LinearAlgebraState, "m00" | "m01" | "m10" | "m11" | "n00" | "n01" | "n10" | "n11" | "order">,
): Matrix2x2 {
  const m: Matrix2x2 = {
    m00: state.m00,
    m01: state.m01,
    m10: state.m10,
    m11: state.m11,
  };
  const n: Matrix2x2 = {
    m00: state.n00,
    m01: state.n01,
    m10: state.n10,
    m11: state.n11,
  };
  return state.order === "NM" ? multiplyMatrices(n, m) : multiplyMatrices(m, n);
}

/**
 * Real eigendirections for a 2x2 matrix. Returns an empty list when the
 * discriminant is negative (rotation-like matrices with complex eigenvalues).
 */
export function computeEigenDirections(matrix: Matrix2x2): EigenDirection[] {
  const trace = matrix.m00 + matrix.m11;
  const det = matrix.m00 * matrix.m11 - matrix.m01 * matrix.m10;
  const discriminant = trace * trace - 4 * det;
  if (discriminant < -1e-9) return [];
  const root = Math.sqrt(Math.max(0, discriminant));
  const eigenvalues = [(trace + root) / 2, (trace - root) / 2];
  const directions: EigenDirection[] = [];
  for (const eigenvalue of eigenvalues) {
    if (directions.some((item) => Math.abs(item.eigenvalue - eigenvalue) < 1e-9)) continue;
    let x = 0;
    let y = 0;
    if (Math.abs(matrix.m01) > 1e-9) {
      x = matrix.m01;
      y = eigenvalue - matrix.m00;
    } else if (Math.abs(matrix.m10) > 1e-9) {
      x = matrix.m11 - eigenvalue;
      y = -matrix.m10;
    } else if (Math.abs(matrix.m11 - eigenvalue) > 1e-9) {
      x = 1;
      y = 0;
    } else if (Math.abs(matrix.m00 - eigenvalue) > 1e-9) {
      x = 0;
      y = 1;
    } else {
      x = 1;
      y = 0;
    }
    const length = Math.hypot(x, y) || 1;
    directions.push({ eigenvalue, x: x / length, y: y / length });
  }
  return directions;
}

export function computeLinearAlgebraDerived(state: LinearAlgebraState): LinearAlgebraDerived {
  const m = matrixOf(state);
  const determinant = m.m00 * m.m11 - m.m01 * m.m10;
  const trace = m.m00 + m.m11;
  const discriminant = trace * trace - 4 * determinant;
  const eigenReal = discriminant >= -1e-9;
  const root = Math.sqrt(Math.max(0, discriminant));
  const eigenvalues = eigenReal ? [(trace + root) / 2, (trace - root) / 2] : [];
  return {
    determinant,
    trace,
    unitSquareArea: Math.abs(determinant),
    basisIndependent: Math.abs(determinant) > 1e-9,
    eigenReal,
    discriminant,
    eigenvalues,
    composition: composeMatrices(state),
    compositionOrder: state.order,
  };
}

function parseNear(rawArg: string): { target: number; tolerance: number } | null {
  const [targetRaw, toleranceRaw] = rawArg.split(",").map((part) => Number(part.trim()));
  if (!Number.isFinite(targetRaw)) return null;
  const tolerance = Number.isFinite(toleranceRaw) ? toleranceRaw : 0.05;
  return { target: targetRaw, tolerance: Math.abs(tolerance) };
}

function evalSingleLinearAlgebraCondition(state: LinearAlgebraState, atom: string): boolean {
  const trimmed = atom.trim();
  if (!trimmed) return false;
  const colon = trimmed.indexOf(":");
  const kind = colon >= 0 ? trimmed.slice(0, colon).trim() : trimmed;
  const arg = colon >= 0 ? trimmed.slice(colon + 1).trim() : "";
  const derived = computeLinearAlgebraDerived(state);

  switch (kind) {
    case "mode_is":
      return state.mode === arg;
    case "m00_near": {
      const near = parseNear(arg);
      return near !== null && Math.abs(state.m00 - near.target) <= near.tolerance;
    }
    case "m01_near": {
      const near = parseNear(arg);
      return near !== null && Math.abs(state.m01 - near.target) <= near.tolerance;
    }
    case "m10_near": {
      const near = parseNear(arg);
      return near !== null && Math.abs(state.m10 - near.target) <= near.tolerance;
    }
    case "m11_near": {
      const near = parseNear(arg);
      return near !== null && Math.abs(state.m11 - near.target) <= near.tolerance;
    }
    case "determinant_near": {
      const near = parseNear(arg);
      return near !== null && Math.abs(derived.determinant - near.target) <= near.tolerance;
    }
    case "trace_near": {
      const near = parseNear(arg);
      return near !== null && Math.abs(derived.trace - near.target) <= near.tolerance;
    }
    case "unit_square_area_near": {
      const near = parseNear(arg);
      return near !== null && Math.abs(derived.unitSquareArea - near.target) <= near.tolerance;
    }
    case "basis_independent":
      return derived.basisIndependent;
    case "eigenvalue_real":
      return derived.eigenReal;
    case "composition_order_is":
      return state.mode === "compose" && state.order === arg;
    default:
      return false;
  }
}

export function evaluateLinearAlgebraCondition(
  state: LinearAlgebraState,
  condition: string,
): boolean {
  return evaluateConditionExpression(condition, (atom) =>
    evalSingleLinearAlgebraCondition(state, atom),
  );
}

function formatMatrix(matrix: Matrix2x2): string {
  return `[[${matrix.m00.toFixed(2)}, ${matrix.m01.toFixed(2)}], [${matrix.m10.toFixed(2)}, ${matrix.m11.toFixed(2)}]]`;
}

export function describeLinearAlgebraState(state: LinearAlgebraState): string {
  const derived = computeLinearAlgebraDerived(state);
  const m = matrixOf(state);
  const eigenText = derived.eigenReal
    ? `real eigenvalues ${derived.eigenvalues.map((value) => value.toFixed(3)).join(", ")}`
    : "complex eigenvalues (no real eigenvectors)";
  if (state.mode === "compose") {
    const n: Matrix2x2 = { m00: state.n00, m01: state.n01, m10: state.n10, m11: state.n11 };
    return `Composition (${state.order === "MN" ? "apply N first, then M" : "apply M first, then N"}): M = ${formatMatrix(m)}, N = ${formatMatrix(n)} -> product ${formatMatrix(derived.composition)}. M has det ${derived.determinant.toFixed(3)}, trace ${derived.trace.toFixed(3)}, area scale ${derived.unitSquareArea.toFixed(3)}, and ${eigenText}.`;
  }
  return `Linear transform M = ${formatMatrix(m)}: det ${derived.determinant.toFixed(3)} (unit-square area scale ${derived.unitSquareArea.toFixed(3)}), trace ${derived.trace.toFixed(3)}, basis ${derived.basisIndependent ? "independent" : "dependent (collapsed)"}, ${eigenText}.`;
}
