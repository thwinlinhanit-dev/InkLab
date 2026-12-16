import { evaluateConditionExpression } from "../condition-expression.ts";

export type GeneticsMode = "punnett" | "pedigree";
export type Genotype = "AA" | "Aa" | "aa";
export type InheritanceMode = "autosomal_recessive" | "autosomal_dominant";

export interface GeneticsLabState {
  mode: GeneticsMode;
  parent1: Genotype;
  parent2: Genotype;
  inheritanceMode: InheritanceMode;
  offspringCount: number;
  seed: number;
}

export interface PunnettResult {
  cells: Genotype[];
  counts: Record<Genotype, number>;
}

export interface GeneticsSimulation {
  offspringCount: number;
  seed: number;
  affectedCount: number;
  unaffectedCount: number;
  observedAffectedRate: number;
  theoreticalAffectedProbability: number;
}

export interface GeneticsDerived {
  punnett: PunnettResult;
  genotypeCounts: Record<Genotype, number>;
  punnettComplete: boolean;
  dominantCount: number;
  recessiveCount: number;
  phenotypeRatio: number | null;
  carrierProbability: number;
  affectedProbability: number;
  simulation: GeneticsSimulation;
}

export const GENOTYPES: readonly Genotype[] = ["AA", "Aa", "aa"];
export const GENETICS_SEED_MAX = 2_147_483_647;

export const GENETICS_RANGES = {
  offspringCount: { min: 0, max: 1000, step: 10 },
  seed: { min: 0, max: GENETICS_SEED_MAX, step: 1 },
} as const;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function finiteOr(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function canonicalGenotype(value: unknown): Genotype | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (trimmed.length !== 2) return null;
  const alleles = trimmed.split("");
  if (!alleles.every((allele) => allele === "A" || allele === "a")) return null;
  const uppercaseCount = alleles.filter((allele) => allele === "A").length;
  return uppercaseCount === 2 ? "AA" : uppercaseCount === 1 ? "Aa" : "aa";
}

function parseGenotype(value: unknown, fallback: Genotype): Genotype {
  return canonicalGenotype(value) ?? fallback;
}

function normalizeSamples(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0;
  return clamp(Math.trunc(value), GENETICS_RANGES.offspringCount.min, GENETICS_RANGES.offspringCount.max);
}

function normalizeSeed(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return 42;
  return clamp(Math.trunc(value), 0, GENETICS_SEED_MAX);
}

function normalizeInheritanceMode(value: unknown): InheritanceMode {
  return value === "autosomal_dominant" ? "autosomal_dominant" : "autosomal_recessive";
}

export function createInitialGeneticsState(cfg: Record<string, unknown>): GeneticsLabState {
  return {
    mode: cfg.mode === "pedigree" ? "pedigree" : "punnett",
    parent1: parseGenotype(cfg.parent1, "AA"),
    parent2: parseGenotype(cfg.parent2, "AA"),
    inheritanceMode: normalizeInheritanceMode(cfg.inheritanceMode),
    offspringCount: normalizeSamples(cfg.offspringCount ?? 100),
    seed: normalizeSeed(cfg.seed ?? 42),
  };
}

function gametesOf(genotype: Genotype): [string, string] {
  return [genotype[0], genotype[1]];
}

/** All four equally likely offspring genotypes from a diploid monohybrid cross. */
export function computePunnett(parent1: Genotype, parent2: Genotype): PunnettResult {
  const g1 = gametesOf(parent1);
  const g2 = gametesOf(parent2);
  const cells: Genotype[] = [];
  for (const allele1 of g1) {
    for (const allele2 of g2) {
      const uppercaseCount = [allele1, allele2].filter((allele) => allele === "A").length;
      cells.push(uppercaseCount === 2 ? "AA" : uppercaseCount === 1 ? "Aa" : "aa");
    }
  }
  const counts: Record<Genotype, number> = { AA: 0, Aa: 0, aa: 0 };
  for (const genotype of cells) counts[genotype] += 1;
  return { cells, counts };
}

/** Local deterministic 32-bit PRNG (mulberry32); never uses Math.random(). */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function isAffected(genotype: Genotype, inheritanceMode: InheritanceMode): boolean {
  return inheritanceMode === "autosomal_recessive" ? genotype === "aa" : genotype !== "aa";
}

/**
 * Deterministic simulated offspring: each offspring independently draws one of
 * the four equally likely Punnett outcomes using a seeded PRNG.
 */
export function runGeneticsSimulation(params: {
  parent1: Genotype;
  parent2: Genotype;
  inheritanceMode: InheritanceMode;
  offspringCount: number;
  seed: number;
}): GeneticsSimulation {
  const p1 = parseGenotype(params.parent1, "AA");
  const p2 = parseGenotype(params.parent2, "AA");
  const mode = normalizeInheritanceMode(params.inheritanceMode);
  const count = normalizeSamples(params.offspringCount);
  const seed = normalizeSeed(params.seed);
  const punnett = computePunnett(p1, p2);
  const rng = mulberry32(seed);
  let affectedCount = 0;
  for (let i = 0; i < count; i += 1) {
    const genotype = punnett.cells[Math.min(3, Math.floor(rng() * 4))];
    if (isAffected(genotype, mode)) affectedCount += 1;
  }
  const affectedProbability =
    mode === "autosomal_recessive"
      ? punnett.counts.aa / 4
      : (punnett.counts.AA + punnett.counts.Aa) / 4;
  return {
    offspringCount: count,
    seed,
    affectedCount,
    unaffectedCount: count - affectedCount,
    observedAffectedRate: count > 0 ? affectedCount / count : 0,
    theoreticalAffectedProbability: affectedProbability,
  };
}

export function computeGeneticsDerived(state: GeneticsLabState): GeneticsDerived {
  const punnett = computePunnett(state.parent1, state.parent2);
  const dominantCount = punnett.counts.AA + punnett.counts.Aa;
  const recessiveCount = punnett.counts.aa;
  const phenotypeRatio = recessiveCount > 0 ? dominantCount / recessiveCount : null;
  const unaffectedCount = punnett.counts.AA + punnett.counts.Aa;
  const carrierProbability =
    state.inheritanceMode === "autosomal_recessive" && unaffectedCount > 0
      ? punnett.counts.Aa / unaffectedCount
      : 0;
  const affectedProbability =
    state.inheritanceMode === "autosomal_recessive"
      ? recessiveCount / 4
      : dominantCount / 4;
  const simulation = runGeneticsSimulation({
    parent1: state.parent1,
    parent2: state.parent2,
    inheritanceMode: state.inheritanceMode,
    offspringCount: state.offspringCount,
    seed: state.seed,
  });
  return {
    punnett,
    genotypeCounts: punnett.counts,
    punnettComplete: state.mode === "punnett",
    dominantCount,
    recessiveCount,
    phenotypeRatio,
    carrierProbability,
    affectedProbability,
    simulation,
  };
}

function parseNear(rawArg: string): { target: number; tolerance: number } | null {
  const [targetRaw, toleranceRaw] = rawArg.split(",").map((part) => Number(part.trim()));
  if (!Number.isFinite(targetRaw)) return null;
  const tolerance = Number.isFinite(toleranceRaw) ? toleranceRaw : 0.05;
  return { target: targetRaw, tolerance: Math.abs(tolerance) };
}

function evalSingleGeneticsCondition(state: GeneticsLabState, atom: string): boolean {
  const trimmed = atom.trim();
  if (!trimmed) return false;
  const colon = trimmed.indexOf(":");
  const kind = colon >= 0 ? trimmed.slice(0, colon).trim() : trimmed;
  const arg = colon >= 0 ? trimmed.slice(colon + 1).trim() : "";
  const derived = computeGeneticsDerived(state);

  switch (kind) {
    case "mode_is":
      return state.mode === arg;
    case "parent1_is": {
      if (state.mode !== "punnett") return false;
      const target = canonicalGenotype(arg);
      return target !== null && state.parent1 === target;
    }
    case "parent2_is": {
      if (state.mode !== "punnett") return false;
      const target = canonicalGenotype(arg);
      return target !== null && state.parent2 === target;
    }
    case "punnett_complete":
      return derived.punnettComplete;
    case "phenotype_ratio_near": {
      if (state.mode !== "punnett" || derived.phenotypeRatio === null) return false;
      const near = parseNear(arg);
      return near !== null && Math.abs(derived.phenotypeRatio - near.target) <= near.tolerance;
    }
    case "carrier_probability_near": {
      if (state.mode !== "punnett") return false;
      const near = parseNear(arg);
      return near !== null && Math.abs(derived.carrierProbability - near.target) <= near.tolerance;
    }
    case "inheritance_mode_is":
      return state.inheritanceMode === arg;
    case "affected_count_gte": {
      if (state.mode !== "punnett") return false;
      const target = Number(arg);
      return Number.isFinite(target) && derived.simulation.affectedCount >= target;
    }
    default:
      return false;
  }
}

export function evaluateGeneticsCondition(state: GeneticsLabState, condition: string): boolean {
  return evaluateConditionExpression(condition, (atom) => evalSingleGeneticsCondition(state, atom));
}

function inheritanceLabel(mode: InheritanceMode): string {
  return mode === "autosomal_recessive" ? "autosomal recessive" : "autosomal dominant";
}

export function describeGeneticsState(state: GeneticsLabState): string {
  const derived = computeGeneticsDerived(state);
  if (state.mode === "pedigree") {
    const selected = inheritanceLabel(state.inheritanceMode);
    const consistent =
      state.inheritanceMode === "autosomal_recessive"
        ? "consistent with two unaffected parents having an affected child"
        : "inconsistent with an affected child from two unaffected parents";
    return `Pedigree identification: selected hypothesis ${selected}; ${consistent}. Evidence: two unaffected parents have an affected child, so a recessive allele can be hidden in both carrier parents.`;
  }
  const ratioText =
    derived.phenotypeRatio === null
      ? "all dominant (no recessive outcomes)"
      : `${derived.dominantCount}:${derived.recessiveCount} (${derived.phenotypeRatio.toFixed(2)}:1 dominant:recessive)`;
  const punnettText = derived.punnett.cells.join(" · ");
  const sim = derived.simulation;
  const carrierText =
    state.inheritanceMode === "autosomal_recessive"
      ? derived.carrierProbability.toFixed(3)
      : "not applicable for autosomal dominant";
  return `Punnett cross ${state.parent1} x ${state.parent2} (${inheritanceLabel(state.inheritanceMode)}): four equally likely outcomes [${punnettText}]; genotype counts AA=${derived.punnett.counts.AA}, Aa=${derived.punnett.counts.Aa}, aa=${derived.punnett.counts.aa}; phenotype ratio ${ratioText}; carrier probability among unaffected siblings ${carrierText}; simulated ${sim.offspringCount} offspring (seed ${sim.seed}) -> ${sim.affectedCount} affected (${(sim.observedAffectedRate * 100).toFixed(1)}% vs theoretical ${(sim.theoreticalAffectedProbability * 100).toFixed(1)}%).`;
}
