import { evaluateConditionExpression } from "../condition-expression.ts";

export type StatsLabMode = "normal" | "regression";

export interface ScatterPoint {
  id: string;
  x: number;
  y: number;
}

export interface StatsLabState {
  mode: StatsLabMode;
  mu: number;
  sigma: number;
  z: number;
  points: ScatterPoint[];
  nextPointId: number;
}

/** Standard normal probability density. */
export function normalPdf(x: number, mu = 0, sigma = 1): number {
  const s = Math.max(0.05, sigma);
  const d = (x - mu) / s;
  return (1 / (s * Math.sqrt(2 * Math.PI))) * Math.exp(-0.5 * d * d);
}

/** Error function approximation (Abramowitz & Stegun 7.1.26, |error| < 1.5e-7). */
export function erf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t +
      0.254829592) *
      t *
      Math.exp(-ax * ax);
  return sign * y;
}

/** Standard normal cumulative distribution Φ(z). */
export function standardNormalCdf(z: number): number {
  return 0.5 * (1 + erf(z / Math.SQRT2));
}

export function computeNormalStats(mu: number, sigma: number, z: number) {
  const s = Math.max(0.05, sigma);
  const x = mu + z * s;
  const densityAtZ = normalPdf(z, 0, 1);
  const leftTail = standardNormalCdf(z);
  const rightTail = Math.max(0, 1 - leftTail);
  const betweenNegZAndZ = Math.max(0, 2 * standardNormalCdf(Math.abs(z)) - 1);
  const standardized = z;
  return { x, densityAtZ, leftTail, rightTail, betweenNegZAndZ, standardized };
}

export interface RegressionStats {
  n: number;
  meanX: number;
  meanY: number;
  slope: number;
  intercept: number;
  r2: number;
  sse: number;
  sst: number;
  correlation: number;
}

export function computeLinearRegression(points: ReadonlyArray<ScatterPoint>): RegressionStats {
  const n = points.length;
  if (n === 0) {
    return { n: 0, meanX: 0, meanY: 0, slope: 0, intercept: 0, r2: 0, sse: 0, sst: 0, correlation: 0 };
  }
  const meanX = points.reduce((acc, p) => acc + p.x, 0) / n;
  const meanY = points.reduce((acc, p) => acc + p.y, 0) / n;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (const p of points) {
    const dx = p.x - meanX;
    const dy = p.y - meanY;
    sxx += dx * dx;
    syy += dy * dy;
    sxy += dx * dy;
  }
  const slope = sxx > 1e-12 ? sxy / sxx : 0;
  const intercept = meanY - slope * meanX;
  let sse = 0;
  for (const p of points) {
    const pred = intercept + slope * p.x;
    const err = p.y - pred;
    sse += err * err;
  }
  const sst = syy;
  const r2 = sst > 1e-12 ? Math.max(0, Math.min(1, 1 - sse / sst)) : sse < 1e-12 ? 1 : 0;
  const correlation = sxx > 1e-12 && syy > 1e-12 ? sxy / Math.sqrt(sxx * syy) : 0;
  return { n, meanX, meanY, slope, intercept, r2, sse, sst, correlation };
}

export function createInitialStatsState(cfg: Record<string, unknown>): StatsLabState {
  const rawPoints = Array.isArray(cfg.points) ? cfg.points : null;
  let points: ScatterPoint[] = [
    { id: "p1", x: 1, y: 2.1 },
    { id: "p2", x: 2, y: 3.9 },
    { id: "p3", x: 3, y: 6.2 },
    { id: "p4", x: 4, y: 7.8 },
    { id: "p5", x: 5, y: 10.3 },
  ];
  if (rawPoints) {
    const parsed = rawPoints
      .map((p, idx) => {
        if (!p || typeof p !== "object") return null;
        const rec = p as { x?: unknown; y?: unknown; id?: unknown };
        const x = Number(rec.x);
        const y = Number(rec.y);
        if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
        return {
          id: typeof rec.id === "string" && rec.id ? rec.id.slice(0, 40) : `p${idx + 1}`,
          x: Math.max(0, Math.min(10, x)),
          y: Math.max(0, Math.min(10, y)),
        };
      })
      .filter((p): p is ScatterPoint => Boolean(p))
      .slice(0, 30);
    if (parsed.length >= 2) points = parsed;
  }
  return {
    mode: cfg.mode === "regression" ? "regression" : "normal",
    mu: typeof cfg.mu === "number" ? cfg.mu : 0,
    sigma: typeof cfg.sigma === "number" ? Math.max(0.1, cfg.sigma) : 1,
    z: typeof cfg.z === "number" ? cfg.z : 1,
    points,
    nextPointId: points.length + 1,
  };
}

function parsePair(raw: string): [number, number] {
  const [a, b] = raw.split(",").map(Number);
  return [Number.isNaN(a) ? 0 : a, Number.isNaN(b) ? 0 : b];
}

function evalSingleStatsCondition(state: StatsLabState, atom: string): boolean {
  const trimmed = atom.trim();
  if (!trimmed) return false;
  const [kind, rawArg = ""] = trimmed.split(":");
  const norm = computeNormalStats(state.mu, state.sigma, state.z);
  const reg = computeLinearRegression(state.points);

  if (kind === "mode_is") return state.mode === rawArg;
  if (kind === "mu_near") {
    const [target, tol] = parsePair(rawArg);
    return Math.abs(state.mu - target) <= (tol || 0.25);
  }
  if (kind === "mu_gte") return state.mu >= Number(rawArg);
  if (kind === "mu_lte") return state.mu <= Number(rawArg);
  if (kind === "sigma_gte") return state.sigma >= Number(rawArg);
  if (kind === "sigma_lte") return state.sigma <= Number(rawArg);
  if (kind === "sigma_near") {
    const [target, tol] = parsePair(rawArg);
    return Math.abs(state.sigma - target) <= (tol || 0.1);
  }
  if (kind === "z_gte") return state.z >= Number(rawArg);
  if (kind === "z_lte") return state.z <= Number(rawArg);
  if (kind === "z_near") {
    const [target, tol] = parsePair(rawArg);
    return Math.abs(state.z - target) <= (tol || 0.15);
  }
  if (kind === "left_tail_lte") return norm.leftTail <= Number(rawArg);
  if (kind === "left_tail_gte") return norm.leftTail >= Number(rawArg);
  if (kind === "right_tail_lte") return norm.rightTail <= Number(rawArg);
  if (kind === "right_tail_gte") return norm.rightTail >= Number(rawArg);
  if (kind === "between_gte") return norm.betweenNegZAndZ >= Number(rawArg);
  if (kind === "point_count_gte") return reg.n >= Number(rawArg);
  if (kind === "point_count_lte") return reg.n <= Number(rawArg);
  if (kind === "r2_gte") return reg.r2 >= Number(rawArg);
  if (kind === "r2_lte") return reg.r2 <= Number(rawArg);
  if (kind === "slope_gte") return reg.slope >= Number(rawArg);
  if (kind === "slope_lte") return reg.slope <= Number(rawArg);
  if (kind === "intercept_near") {
    const [target, tol] = parsePair(rawArg);
    return Math.abs(reg.intercept - target) <= (tol || 0.25);
  }
  if (kind === "correlation_gte") return reg.correlation >= Number(rawArg);
  if (kind === "correlation_lte") return reg.correlation <= Number(rawArg);
  if (kind === "has_outlier") {
    // At least one point lies far from the regression line.
    if (reg.n < 3) return false;
    return state.points.some((p) => {
      const pred = reg.intercept + reg.slope * p.x;
      return Math.abs(p.y - pred) >= 2 || p.x >= 8 || p.x <= 0.5;
    });
  }
  return false;
}

export function evaluateStatsCondition(state: StatsLabState, expectedCondition: string): boolean {
  return evaluateConditionExpression(expectedCondition, (atom) =>
    evalSingleStatsCondition(state, atom),
  );
}
