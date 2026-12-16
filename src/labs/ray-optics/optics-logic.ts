import { evaluateConditionExpression } from "../condition-expression.ts";

export type LensType = "convex" | "concave";

export interface OpticsLabState {
  lensType: LensType;
  /** Signed focal length in cm: positive for converging (convex), negative for diverging (concave). */
  focalLengthCm: number;
  objectDistanceCm: number;
  objectHeightCm: number;
  screenDistanceCm: number;
  raysVisible: boolean;
}

export interface LensImageResult {
  focalLengthCm: number;
  objectDistanceCm: number;
  imageAtInfinity: boolean;
  imageDistanceCm: number | null;
  magnification: number | null;
  imageHeightCm: number | null;
  imageReal: boolean;
  imageInverted: boolean;
  imageMagnified: boolean;
  screenFocused: boolean;
}

export const OPTICS_RANGES = {
  focalLengthCm: { min: 5, max: 30, step: 0.5 },
  objectDistanceCm: { min: 2, max: 80, step: 0.5 },
  objectHeightCm: { min: 1, max: 10, step: 0.25 },
  screenDistanceCm: { min: 0, max: 80, step: 0.5 },
} as const;

const FOCUS_TOLERANCE_CM = 0.5;
const INFINITY_EPSILON = 1e-9;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function finiteOr(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

export function createInitialOpticsState(cfg: Record<string, unknown>): OpticsLabState {
  const rawFocal = finiteOr(cfg.focalLengthCm, 10);
  const lensType: LensType =
    cfg.lensType === "concave" || (cfg.lensType === undefined && rawFocal < 0)
      ? "concave"
      : cfg.lensType === "convex"
        ? "convex"
        : "convex";
  const focalMagnitude = clamp(Math.abs(rawFocal || 10), 5, 30);
  return {
    lensType,
    focalLengthCm: lensType === "concave" ? -focalMagnitude : focalMagnitude,
    objectDistanceCm: clamp(finiteOr(cfg.objectDistanceCm, 30), 2, 80),
    objectHeightCm: clamp(finiteOr(cfg.objectHeightCm, 4), 1, 10),
    screenDistanceCm: clamp(finiteOr(cfg.screenDistanceCm, 15), 0, 80),
    raysVisible: cfg.raysVisible !== false,
  };
}

/**
 * Paraxial thin-lens equations: 1/f = 1/do + 1/di, m = -di/do.
 * Convex f > 0, concave f < 0. Real images (di > 0) form opposite the object
 * and can be focused on a screen; virtual images (di < 0) are upright and
 * cannot be projected. At do = f the outgoing rays are parallel (infinity).
 */
export function computeLens(
  state: Pick<
    OpticsLabState,
    "focalLengthCm" | "objectDistanceCm" | "objectHeightCm" | "screenDistanceCm"
  >,
): LensImageResult {
  const f = state.focalLengthCm;
  const doValue = state.objectDistanceCm;
  const imageAtInfinity = Math.abs(doValue - f) < INFINITY_EPSILON;

  if (imageAtInfinity) {
    return {
      focalLengthCm: f,
      objectDistanceCm: doValue,
      imageAtInfinity: true,
      imageDistanceCm: null,
      magnification: null,
      imageHeightCm: null,
      imageReal: false,
      imageInverted: false,
      imageMagnified: false,
      screenFocused: false,
    };
  }

  const di = (doValue * f) / (doValue - f);
  const magnification = -di / doValue;
  const imageReal = di > 0;
  const imageInverted = magnification < 0;
  const imageMagnified = Math.abs(magnification) > 1 + 1e-9;
  const screenFocused =
    imageReal && Math.abs(state.screenDistanceCm - di) <= FOCUS_TOLERANCE_CM + 1e-9;

  return {
    focalLengthCm: f,
    objectDistanceCm: doValue,
    imageAtInfinity: false,
    imageDistanceCm: di,
    magnification,
    imageHeightCm: magnification * state.objectHeightCm,
    imageReal,
    imageInverted,
    imageMagnified,
    screenFocused,
  };
}

function parseNear(rawArg: string): { target: number; tolerance: number } | null {
  const [targetRaw, toleranceRaw] = rawArg.split(",").map((part) => Number(part.trim()));
  if (!Number.isFinite(targetRaw)) return null;
  const tolerance = Number.isFinite(toleranceRaw) ? toleranceRaw : 0.5;
  return { target: targetRaw, tolerance: Math.abs(tolerance) };
}

function evalSingleOpticsCondition(state: OpticsLabState, atom: string): boolean {
  const trimmed = atom.trim();
  if (!trimmed) return false;
  const colon = trimmed.indexOf(":");
  const kind = colon >= 0 ? trimmed.slice(0, colon).trim() : trimmed;
  const arg = colon >= 0 ? trimmed.slice(colon + 1).trim() : "";
  const lens = computeLens(state);

  switch (kind) {
    case "lens_type_is":
      return state.lensType === arg;
    case "focal_length_near": {
      const near = parseNear(arg);
      return near !== null && Math.abs(state.focalLengthCm - near.target) <= near.tolerance;
    }
    case "object_distance_near": {
      const near = parseNear(arg);
      return near !== null && Math.abs(state.objectDistanceCm - near.target) <= near.tolerance;
    }
    case "image_distance_near": {
      if (lens.imageAtInfinity || lens.imageDistanceCm === null) return false;
      const near = parseNear(arg);
      return near !== null && Math.abs(lens.imageDistanceCm - near.target) <= near.tolerance;
    }
    case "magnification_near": {
      if (lens.imageAtInfinity || lens.magnification === null) return false;
      const near = parseNear(arg);
      return near !== null && Math.abs(lens.magnification - near.target) <= near.tolerance;
    }
    case "image_real_is":
      if (lens.imageAtInfinity) return false;
      return lens.imageReal === (arg !== "false");
    case "image_inverted_is":
      if (lens.imageAtInfinity) return false;
      return lens.imageInverted === (arg !== "false");
    case "image_magnified_is":
      if (lens.imageAtInfinity) return false;
      return lens.imageMagnified === (arg !== "false");
    case "screen_focused":
      return lens.screenFocused;
    case "rays_visible_is":
      return state.raysVisible === (arg !== "false");
    default:
      return false;
  }
}

export function evaluateOpticsCondition(state: OpticsLabState, condition: string): boolean {
  return evaluateConditionExpression(condition, (atom) => evalSingleOpticsCondition(state, atom));
}

export function describeOpticsState(state: OpticsLabState): string {
  const lens = computeLens(state);
  const orientation = state.lensType;
  if (lens.imageAtInfinity) {
    return `Thin lens (${orientation}, f=${state.focalLengthCm.toFixed(1)} cm): object at ${state.objectDistanceCm.toFixed(1)} cm (focal point) -> image at infinity (parallel rays), screen at ${state.screenDistanceCm.toFixed(1)} cm out of focus.`;
  }
  const di = lens.imageDistanceCm ?? 0;
  const m = lens.magnification ?? 0;
  const kind = lens.imageReal ? "real, inverted" : "virtual, upright";
  return `Thin lens (${orientation}, f=${state.focalLengthCm.toFixed(1)} cm): object ${state.objectDistanceCm.toFixed(1)} cm, height ${state.objectHeightCm.toFixed(1)} cm -> image at ${di.toFixed(2)} cm (${kind}${lens.imageMagnified ? ", magnified" : ", reduced/equal"}), m=${m.toFixed(3)}, image height ${(lens.imageHeightCm ?? 0).toFixed(2)} cm; screen ${state.screenDistanceCm.toFixed(1)} cm is ${lens.screenFocused ? "in focus" : "out of focus"}.`;
}
