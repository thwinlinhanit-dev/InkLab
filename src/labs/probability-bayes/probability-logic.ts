import { evaluateConditionExpression } from "../condition-expression.ts";

export type ProbabilityMode = "bayes" | "simulation";

export interface ProbabilityLabState {
  mode: ProbabilityMode;
  prior: number;
  sensitivity: number;
  falsePositive: number;
  samples: number;
  seed: number;
}

export interface BayesResult {
  prior: number;
  sensitivity: number;
  falsePositive: number;
  truePositiveRate: number;
  falsePositiveRate: number;
  positiveRate: number;
  posterior: number;
  jointTruePositive: number;
  jointFalsePositive: number;
}

export interface SimulationResult {
  samples: number;
  seed: number;
  truePositives: number;
  falsePositives: number;
  falseNegatives: number;
  trueNegatives: number;
  positives: number;
  observedPositiveRate: number;
  observedPosterior: number;
}

export const SEED_MAX = 2_147_483_647;

export const PROBABILITY_RANGES = {
  probability: { min: 0, max: 1, step: 0.001 },
  samples: { min: 0, max: 10000, step: 100 },
  seed: { min: 0, max: SEED_MAX, step: 1 },
} as const;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function finiteOr(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function normalizeSamples(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0;
  return clamp(Math.trunc(value), 0, 10000);
}

function normalizeSeed(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return 42;
  return clamp(Math.trunc(value), 0, SEED_MAX);
}

export function createInitialProbabilityState(cfg: Record<string, unknown>): ProbabilityLabState {
  return {
    mode: cfg.mode === "simulation" ? "simulation" : "bayes",
    prior: clamp(finiteOr(cfg.prior, 0.1), 0, 1),
    sensitivity: clamp(finiteOr(cfg.sensitivity, 0.9), 0, 1),
    falsePositive: clamp(finiteOr(cfg.falsePositive, 0.2), 0, 1),
    samples: normalizeSamples(cfg.samples ?? 0),
    seed: normalizeSeed(cfg.seed ?? 42),
  };
}

/**
 * Bayes' theorem for a binary test:
 * P(D|+) = sensitivity * prior / (sensitivity * prior + falsePositive * (1 - prior)).
 * A zero denominator (no positive tests possible) returns posterior 0 safely.
 */
export function computeBayes(
  prior: number,
  sensitivity: number,
  falsePositive: number,
): BayesResult {
  const p = clamp(Number.isFinite(prior) ? prior : 0, 0, 1);
  const sens = clamp(Number.isFinite(sensitivity) ? sensitivity : 0, 0, 1);
  const fpr = clamp(Number.isFinite(falsePositive) ? falsePositive : 0, 0, 1);
  const jointTruePositive = sens * p;
  const jointFalsePositive = fpr * (1 - p);
  const positiveRate = jointTruePositive + jointFalsePositive;
  const posterior = positiveRate > 0 ? jointTruePositive / positiveRate : 0;
  return {
    prior: p,
    sensitivity: sens,
    falsePositive: fpr,
    truePositiveRate: jointTruePositive,
    falsePositiveRate: jointFalsePositive,
    positiveRate,
    posterior,
    jointTruePositive,
    jointFalsePositive,
  };
}

/** Standard 32-bit seeded PRNG (mulberry32); deterministic across platforms. */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface SimulationParams {
  prior: number;
  sensitivity: number;
  falsePositive: number;
  samples: number;
  seed: number;
}

/**
 * Monte Carlo trial simulation. For each simulated person, draw whether they
 * have the condition, then draw whether the test is positive with the
 * appropriate sensitivity/false-positive probability. Uses only the seeded
 * PRNG so identical inputs always produce identical results.
 */
export function runSimulation(params: SimulationParams): SimulationResult {
  const n = normalizeSamples(params.samples);
  const seed = normalizeSeed(params.seed);
  const p = clamp(Number.isFinite(params.prior) ? params.prior : 0, 0, 1);
  const sens = clamp(Number.isFinite(params.sensitivity) ? params.sensitivity : 0, 0, 1);
  const fpr = clamp(Number.isFinite(params.falsePositive) ? params.falsePositive : 0, 0, 1);
  const rng = mulberry32(seed);

  let truePositives = 0;
  let falsePositives = 0;
  let falseNegatives = 0;
  let trueNegatives = 0;

  for (let i = 0; i < n; i += 1) {
    const hasCondition = rng() < p;
    const testsPositive = rng() < (hasCondition ? sens : fpr);
    if (hasCondition && testsPositive) truePositives += 1;
    else if (hasCondition && !testsPositive) falseNegatives += 1;
    else if (!hasCondition && testsPositive) falsePositives += 1;
    else trueNegatives += 1;
  }

  const positives = truePositives + falsePositives;
  return {
    samples: n,
    seed,
    truePositives,
    falsePositives,
    falseNegatives,
    trueNegatives,
    positives,
    observedPositiveRate: n > 0 ? positives / n : 0,
    observedPosterior: positives > 0 ? truePositives / positives : 0,
  };
}

function parseNear(rawArg: string): { target: number; tolerance: number } | null {
  const [targetRaw, toleranceRaw] = rawArg.split(",").map((part) => Number(part.trim()));
  if (!Number.isFinite(targetRaw)) return null;
  const tolerance = Number.isFinite(toleranceRaw) ? toleranceRaw : 0.05;
  return { target: targetRaw, tolerance: Math.abs(tolerance) };
}

function evalSingleProbabilityCondition(state: ProbabilityLabState, atom: string): boolean {
  const trimmed = atom.trim();
  if (!trimmed) return false;
  const colon = trimmed.indexOf(":");
  const kind = colon >= 0 ? trimmed.slice(0, colon).trim() : trimmed;
  const arg = colon >= 0 ? trimmed.slice(colon + 1).trim() : "";
  const bayes = computeBayes(state.prior, state.sensitivity, state.falsePositive);
  let simulation: SimulationResult | null = null;
  const getSimulation = (): SimulationResult => {
    if (!simulation) {
      simulation = runSimulation({
        prior: state.prior,
        sensitivity: state.sensitivity,
        falsePositive: state.falsePositive,
        samples: state.samples,
        seed: state.seed,
      });
    }
    return simulation;
  };

  switch (kind) {
    case "mode_is":
      return state.mode === arg;
    case "prior_near": {
      const near = parseNear(arg);
      return near !== null && Math.abs(state.prior - near.target) <= near.tolerance;
    }
    case "sensitivity_near": {
      const near = parseNear(arg);
      return near !== null && Math.abs(state.sensitivity - near.target) <= near.tolerance;
    }
    case "false_positive_near": {
      const near = parseNear(arg);
      return near !== null && Math.abs(state.falsePositive - near.target) <= near.tolerance;
    }
    case "posterior_near": {
      const near = parseNear(arg);
      return near !== null && Math.abs(bayes.posterior - near.target) <= near.tolerance;
    }
    case "posterior_gte": {
      const target = Number(arg);
      return Number.isFinite(target) && bayes.posterior >= target;
    }
    case "posterior_lte": {
      const target = Number(arg);
      return Number.isFinite(target) && bayes.posterior <= target;
    }
    case "positive_rate_near": {
      const near = parseNear(arg);
      return near !== null && Math.abs(bayes.positiveRate - near.target) <= near.tolerance;
    }
    case "samples_gte": {
      const target = Number(arg);
      return Number.isFinite(target) && state.samples >= target;
    }
    case "samples_lte": {
      const target = Number(arg);
      return Number.isFinite(target) && state.samples <= target;
    }
    case "observed_positive_rate_near": {
      if (state.mode !== "simulation") return false;
      const near = parseNear(arg);
      return (
        near !== null &&
        Math.abs(getSimulation().observedPositiveRate - near.target) <= near.tolerance
      );
    }
    case "observed_posterior_near": {
      if (state.mode !== "simulation") return false;
      const near = parseNear(arg);
      return (
        near !== null &&
        Math.abs(getSimulation().observedPosterior - near.target) <= near.tolerance
      );
    }
    default:
      return false;
  }
}

export function evaluateProbabilityCondition(
  state: ProbabilityLabState,
  condition: string,
): boolean {
  return evaluateConditionExpression(condition, (atom) =>
    evalSingleProbabilityCondition(state, atom),
  );
}

export function describeProbabilityState(state: ProbabilityLabState): string {
  const bayes = computeBayes(state.prior, state.sensitivity, state.falsePositive);
  if (state.mode === "bayes") {
    const zeroNote =
      bayes.positiveRate === 0
        ? " No positive tests are possible with these settings, so the posterior is defined as 0."
        : "";
    return `Bayes' theorem: prior ${(bayes.prior * 100).toFixed(2)}%, sensitivity ${(bayes.sensitivity * 100).toFixed(1)}%, false-positive ${(bayes.falsePositive * 100).toFixed(1)}% -> P(+) = ${(bayes.positiveRate * 100).toFixed(3)}%, P(condition|positive) = ${(bayes.posterior * 100).toFixed(2)}%.${zeroNote}`;
  }
  const sim = runSimulation({
    prior: state.prior,
    sensitivity: state.sensitivity,
    falsePositive: state.falsePositive,
    samples: state.samples,
    seed: state.seed,
  });
  if (sim.samples === 0) {
    return `Seeded simulation (seed ${state.seed}, 0 trials): no trials yet; increase the trial count to observe positive tests and posterior estimates.`;
  }
  const zeroPositiveNote =
    sim.positives === 0
      ? " No positive tests were observed in this run; observed posterior is reported as 0."
      : "";
  return `Seeded simulation (seed ${state.seed}, ${state.samples} trials): ${sim.positives} positive tests (${(sim.observedPositiveRate * 100).toFixed(2)}% observed rate, theoretical ${(bayes.positiveRate * 100).toFixed(2)}%); observed P(condition|positive) = ${(sim.observedPosterior * 100).toFixed(2)}% vs theoretical ${(bayes.posterior * 100).toFixed(2)}%.${zeroPositiveNote}`;
}
