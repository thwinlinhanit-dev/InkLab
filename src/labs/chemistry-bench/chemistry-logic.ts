import { evaluateConditionExpression } from "../condition-expression.ts";

export type ChemistryMode = "dilution" | "ph" | "titration";
export type SolutionKind = "strong-acid" | "strong-base";

export interface ChemistryLabState {
  mode: ChemistryMode;
  stockMolarity: number;
  stockVolumeMl: number;
  finalVolumeMl: number;
  solutionKind: SolutionKind;
  phMolarity: number;
  analyteMolarity: number;
  analyteVolumeMl: number;
  titrantMolarity: number;
  titrantVolumeMl: number;
  stepCount: number;
}

export interface DilutionResult {
  molarity: number;
  dilutionFactor: number;
  soluteMmol: number;
}

export interface PhResult {
  ph: number;
  poh: number;
  molarity: number;
  solutionKind: SolutionKind;
}

export interface TitrationResult {
  ph: number;
  poh: number;
  equivalenceReached: boolean;
  equivalencePointVolumeMl: number;
  analyteMmol: number;
  titrantMmol: number;
  totalVolumeMl: number;
  excessAcidMmol: number;
  excessBaseMmol: number;
}

export interface ChemistryDerived {
  molarity: number;
  dilutionFactor?: number;
  ph?: number;
  poh?: number;
  equivalenceVolumeMl?: number;
  molesSolute?: number;
}

export const CHEMISTRY_RANGES = {
  stockMolarity: { min: 0.01, max: 5, step: 0.05 },
  stockVolumeMl: { min: 5, max: 100, step: 1 },
  finalVolumeMl: { min: 5, max: 1000, step: 5 },
  phMolarity: { min: 0.001, max: 1, step: 0.001 },
  analyteMolarity: { min: 0.001, max: 1, step: 0.005 },
  analyteVolumeMl: { min: 5, max: 100, step: 1 },
  titrantMolarity: { min: 0.001, max: 1, step: 0.005 },
  titrantVolumeMl: { min: 0, max: 100, step: 0.1 },
} as const;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function finiteOr(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

export function createInitialChemistryState(cfg: Record<string, unknown>): ChemistryLabState {
  const mode: ChemistryMode =
    cfg.mode === "ph" || cfg.mode === "titration" ? cfg.mode : "dilution";
  const solutionKind: SolutionKind =
    cfg.solutionKind === "strong-base" ? "strong-base" : "strong-acid";
  const stockVolumeMl = clamp(finiteOr(cfg.stockVolumeMl, 25), 5, 100);
  // Dilution requires V2 >= V1 > 0; configs with V2 < V1 clamp up to V1.
  const finalVolumeMl = clamp(
    finiteOr(cfg.finalVolumeMl, 100),
    stockVolumeMl,
    CHEMISTRY_RANGES.finalVolumeMl.max,
  );
  return {
    mode,
    stockMolarity: clamp(finiteOr(cfg.stockMolarity, 2), 0.01, 5),
    stockVolumeMl,
    finalVolumeMl,
    solutionKind,
    phMolarity: clamp(finiteOr(cfg.phMolarity, 0.01), 0.001, 1),
    analyteMolarity: clamp(finiteOr(cfg.analyteMolarity, 0.1), 0.001, 1),
    analyteVolumeMl: clamp(finiteOr(cfg.analyteVolumeMl, 25), 5, 100),
    titrantMolarity: clamp(finiteOr(cfg.titrantMolarity, 0.1), 0.001, 1),
    titrantVolumeMl: clamp(finiteOr(cfg.titrantVolumeMl, 0), 0, 100),
    stepCount: clamp(Math.trunc(finiteOr(cfg.stepCount, 0)), 0, 1_000_000),
  };
}

/**
 * Ideal dilution with V2 >= V1 > 0: moles of solute are conserved,
 * C2 = C1 * V1 / V2 and dilution factor = V2 / V1.
 */
export function computeDilution(
  state: Pick<ChemistryLabState, "stockMolarity" | "stockVolumeMl" | "finalVolumeMl">,
): DilutionResult {
  const stockMolarity = Math.max(0, state.stockMolarity);
  const stockVolumeMl = Math.max(0.001, state.stockVolumeMl);
  const finalVolumeMl = Math.max(stockVolumeMl, state.finalVolumeMl);
  return {
    molarity: (stockMolarity * stockVolumeMl) / finalVolumeMl,
    dilutionFactor: finalVolumeMl / stockVolumeMl,
    soluteMmol: stockMolarity * stockVolumeMl,
  };
}

/**
 * Ideal pH at 25 C for a strong monoprotic acid/base within [0.001, 1.0] M.
 * Strong acid: pH = -log10(C). Strong base: pOH = -log10(C), pH = 14 - pOH.
 */
export function phFromConcentration(kind: SolutionKind, concentration: number): number {
  const c = clamp(concentration, 0.001, 1);
  if (kind === "strong-acid") return -Math.log10(c);
  return 14 + Math.log10(c);
}

export function computePh(
  state: Pick<ChemistryLabState, "solutionKind" | "phMolarity">,
): PhResult {
  const molarity = clamp(state.phMolarity, 0.001, 1);
  const ph = phFromConcentration(state.solutionKind, molarity);
  return {
    molarity,
    solutionKind: state.solutionKind,
    ph,
    poh: 14 - ph,
  };
}

/**
 * Strong acid analyte titrated with strong base titrant.
 * All amounts are in mmol (M * mL = mmol); the equivalence point is
 * Ca * Va = Cb * Vb. Outside equivalence, the excess strong species sets pH.
 */
export function computeTitration(
  state: Pick<
    ChemistryLabState,
    "analyteMolarity" | "analyteVolumeMl" | "titrantMolarity" | "titrantVolumeMl"
  >,
): TitrationResult {
  const analyteMmol = Math.max(0, state.analyteMolarity) * Math.max(0, state.analyteVolumeMl);
  const titrantMmol = Math.max(0, state.titrantMolarity) * Math.max(0, state.titrantVolumeMl);
  const totalVolumeMl = Math.max(0.001, state.analyteVolumeMl + state.titrantVolumeMl);
  const differenceMmol = titrantMmol - analyteMmol;
  const equivalenceReached = Math.abs(differenceMmol) <= 1e-9;
  const equivalencePointVolumeMl =
    state.titrantMolarity > 0 ? analyteMmol / state.titrantMolarity : 0;

  let ph = 7;
  if (!equivalenceReached) {
    if (differenceMmol < 0) {
      const concentration = Math.abs(differenceMmol) / totalVolumeMl;
      ph = Math.min(7, -Math.log10(concentration));
    } else {
      const concentration = differenceMmol / totalVolumeMl;
      ph = Math.max(7, 14 + Math.log10(concentration));
    }
  }

  return {
    ph,
    poh: 14 - ph,
    equivalenceReached,
    equivalencePointVolumeMl,
    analyteMmol,
    titrantMmol,
    totalVolumeMl,
    excessAcidMmol: differenceMmol < 0 ? -differenceMmol : 0,
    excessBaseMmol: differenceMmol > 0 ? differenceMmol : 0,
  };
}

/** Mode-scoped derived summary values; undefined means that verb is false in this mode. */
export function computeChemistryDerived(state: ChemistryLabState): ChemistryDerived {
  if (state.mode === "dilution") {
    const dilution = computeDilution(state);
    return {
      molarity: dilution.molarity,
      dilutionFactor: dilution.dilutionFactor,
      molesSolute: dilution.soluteMmol,
    };
  }
  if (state.mode === "ph") {
    const result = computePh(state);
    return {
      molarity: result.molarity,
      ph: result.ph,
      poh: result.poh,
    };
  }
  const titration = computeTitration(state);
  return {
    molarity: state.analyteMolarity,
    ph: titration.ph,
    poh: titration.poh,
    equivalenceVolumeMl: titration.equivalencePointVolumeMl,
    molesSolute: titration.analyteMmol,
  };
}

function parseNear(rawArg: string): { target: number; tolerance: number } | null {
  const [targetRaw, toleranceRaw] = rawArg.split(",").map((part) => Number(part.trim()));
  if (!Number.isFinite(targetRaw)) return null;
  const tolerance = Number.isFinite(toleranceRaw) ? toleranceRaw : 0.05;
  return { target: targetRaw, tolerance: Math.abs(tolerance) };
}

function evalSingleChemistryCondition(state: ChemistryLabState, atom: string): boolean {
  const trimmed = atom.trim();
  if (!trimmed) return false;
  const colon = trimmed.indexOf(":");
  const kind = colon >= 0 ? trimmed.slice(0, colon).trim() : trimmed;
  const arg = colon >= 0 ? trimmed.slice(colon + 1).trim() : "";
  const derived = computeChemistryDerived(state);
  const titration = state.mode === "titration" ? computeTitration(state) : null;

  switch (kind) {
    case "mode_is":
      return state.mode === arg;
    case "solution_kind_is":
      // solution kind is defined for the pH and titration benches only.
      return (
        (state.mode === "ph" || state.mode === "titration") &&
        state.solutionKind === arg
      );
    case "molarity_near": {
      const near = parseNear(arg);
      return near !== null && Math.abs(derived.molarity - near.target) <= near.tolerance;
    }
    case "molarity_gte": {
      const target = Number(arg);
      return Number.isFinite(target) && derived.molarity >= target;
    }
    case "molarity_lte": {
      const target = Number(arg);
      return Number.isFinite(target) && derived.molarity <= target;
    }
    case "dilution_factor_gte": {
      if (state.mode !== "dilution" || derived.dilutionFactor === undefined) return false;
      const target = Number(arg);
      return Number.isFinite(target) && derived.dilutionFactor >= target;
    }
    case "ph_near": {
      if (derived.ph === undefined) return false;
      const near = parseNear(arg);
      return near !== null && Math.abs(derived.ph - near.target) <= near.tolerance;
    }
    case "ph_gte": {
      if (derived.ph === undefined) return false;
      const target = Number(arg);
      return Number.isFinite(target) && derived.ph >= target;
    }
    case "ph_lte": {
      if (derived.ph === undefined) return false;
      const target = Number(arg);
      return Number.isFinite(target) && derived.ph <= target;
    }
    case "titrant_volume_near": {
      if (state.mode !== "titration") return false;
      const near = parseNear(arg);
      return (
        near !== null && Math.abs(state.titrantVolumeMl - near.target) <= near.tolerance
      );
    }
    case "equivalence_reached":
      return titration !== null && titration.equivalenceReached;
    default:
      return false;
  }
}

export function evaluateChemistryCondition(state: ChemistryLabState, condition: string): boolean {
  return evaluateConditionExpression(condition, (atom) => evalSingleChemistryCondition(state, atom));
}

export function describeChemistryState(state: ChemistryLabState): string {
  const derived = computeChemistryDerived(state);
  if (state.mode === "dilution") {
    const dilution = computeDilution(state);
    return `Dilution: ${state.stockMolarity.toFixed(2)} M x ${state.stockVolumeMl.toFixed(1)} mL diluted to ${state.finalVolumeMl.toFixed(1)} mL -> ${dilution.molarity.toFixed(3)} M (factor ${dilution.dilutionFactor.toFixed(2)}x, solute ${dilution.soluteMmol.toFixed(2)} mmol; ideal, 25 C).`;
  }
  if (state.mode === "ph") {
    const result = computePh(state);
    const category = result.ph < 6.995 ? "acidic" : result.ph > 7.005 ? "basic" : "neutral";
    return `pH bench: ${result.solutionKind} ${result.molarity.toFixed(3)} M -> pH ${result.ph.toFixed(2)}, pOH ${result.poh.toFixed(2)} (${category}; ideal strong electrolyte, 25 C).`;
  }
  const titration = computeTitration(state);
  const category = titration.ph < 6.995 ? "acidic" : titration.ph > 7.005 ? "basic" : "neutral";
  return `Titration: strong acid ${state.analyteMolarity.toFixed(3)} M (${state.analyteVolumeMl.toFixed(1)} mL) + strong base ${state.titrantMolarity.toFixed(3)} M (${state.titrantVolumeMl.toFixed(2)} mL) -> pH ${titration.ph.toFixed(2)}, pOH ${titration.poh.toFixed(2)} (${category}); equivalence at ${titration.equivalencePointVolumeMl.toFixed(2)} mL${titration.equivalenceReached ? " (reached)" : ""} (ideal, 25 C).`;
}
