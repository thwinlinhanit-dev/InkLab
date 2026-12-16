export type PhysicsLabMode = "projectile" | "pendulum" | "waves" | "collisions";

export interface PhysicsLabState {
  mode: PhysicsLabMode;
  speed: number;
  angleDeg: number;
  gravity: number;
  lengthM: number;
  releaseDeg: number;
  freq1: number;
  freq2: number;
  phaseDeg: number;
  simTime: number;
  /** Collision mode parameters (optional so legacy state literals stay valid). */
  m1?: number;
  m2?: number;
  u1?: number;
  u2?: number;
  restitution?: number;
  collisionDim?: "1d" | "2d";
  collisionAngleDeg?: number;
}

export function computeProjectileStats(speed: number, angleDeg: number, gravity: number) {
  const rad = (angleDeg * Math.PI) / 180;
  const vx = speed * Math.cos(rad);
  const vy0 = speed * Math.sin(rad);
  const g = Math.max(0.5, gravity);
  const flightTime = (2 * vy0) / g;
  const maxHeight = (vy0 * vy0) / (2 * g);
  const range = vx * flightTime;
  return { vx, vy0, flightTime, maxHeight, range };
}

export function computePendulumState(
  lengthM: number,
  releaseDeg: number,
  gravity: number,
  simTime: number,
) {
  const g = Math.max(0.5, gravity);
  const l = Math.max(0.25, lengthM);
  const omega = Math.sqrt(g / l);
  const period = (2 * Math.PI) / omega;
  const thetaMax = (releaseDeg * Math.PI) / 180;
  const thetaRad = thetaMax * Math.cos(omega * simTime);
  const thetaDeg = (thetaRad * 180) / Math.PI;
  const maxHeightDrop = l * (1 - Math.cos(thetaMax));
  const currentHeightDrop = l * (1 - Math.cos(thetaRad));
  const peRatio = maxHeightDrop > 1e-6 ? currentHeightDrop / maxHeightDrop : 0;
  const keRatio = Math.max(0, 1 - peRatio);
  return { period, omega, thetaRad, thetaDeg, peRatio, keRatio };
}

/**
 * Deterministic 1D or oblique 2D collision solver with restitution e.
 * Normal impulse conserves momentum exactly; tangential velocity is unchanged.
 */
export function computeCollisionStats(state: PhysicsLabState) {
  const m1 = Math.max(0.1, state.m1 ?? 2);
  const m2 = Math.max(0.1, state.m2 ?? 3);
  const u1 = state.u1 ?? 4;
  const u2 = state.u2 ?? -1;
  const e = Math.max(0, Math.min(1, state.restitution ?? 1));
  const dim = state.collisionDim === "2d" ? "2d" : "1d";
  const theta = dim === "2d" ? ((state.collisionAngleDeg ?? 0) * Math.PI) / 180 : 0;
  const nx = Math.cos(theta);
  const ny = Math.sin(theta);
  // tx, ty perpendicular to normal
  const tx = -ny;
  const ty = nx;

  const v1n0 = u1 * nx;
  const v2n0 = u2 * nx;
  const v1t0 = u1 * tx;
  const v2t0 = u2 * tx;

  const v1n1 = ((m1 - e * m2) * v1n0 + (1 + e) * m2 * v2n0) / (m1 + m2);
  const v2n1 = ((m2 - e * m1) * v2n0 + (1 + e) * m1 * v1n0) / (m1 + m2);

  const v1x = v1n1 * nx + v1t0 * tx;
  const v1y = v1n1 * ny + v1t0 * ty;
  const v2x = v2n1 * nx + v2t0 * tx;
  const v2y = v2n1 * ny + v2t0 * ty;

  const beforePx = m1 * u1 + m2 * u2;
  const beforePy = 0;
  const afterPx = m1 * v1x + m2 * v2x;
  const afterPy = m1 * v1y + m2 * v2y;

  const keBefore = 0.5 * m1 * u1 * u1 + 0.5 * m2 * u2 * u2;
  const keAfter =
    0.5 * m1 * (v1x * v1x + v1y * v1y) + 0.5 * m2 * (v2x * v2x + v2y * v2y);

  return {
    m1,
    m2,
    u1,
    u2,
    e,
    dim,
    v1x,
    v1y,
    v2x,
    v2y,
    v1Speed: Math.hypot(v1x, v1y),
    v2Speed: Math.hypot(v2x, v2y),
    pBefore: Math.hypot(beforePx, beforePy),
    pAfter: Math.hypot(afterPx, afterPy),
    pxBefore: beforePx,
    pxAfter: afterPx,
    pyAfter: afterPy,
    momentumError: Math.hypot(afterPx - beforePx, afterPy - beforePy),
    keBefore,
    keAfter,
    keLost: Math.max(0, keBefore - keAfter),
  };
}

export function evaluatePhysicsCondition(
  state: PhysicsLabState,
  expectedCondition: string,
): boolean {
  const trimmed = expectedCondition.trim();
  if (!trimmed) return false;
  if (trimmed.includes("&&")) {
    return trimmed
      .split("&&")
      .every((part) => evaluatePhysicsCondition(state, part.trim()));
  }
  if (trimmed.includes("||")) {
    return trimmed
      .split("||")
      .some((part) => evaluatePhysicsCondition(state, part.trim()));
  }

  const [kind, rawArg] = trimmed.split(":");
  const proj = computeProjectileStats(state.speed, state.angleDeg, state.gravity);
  const pend = computePendulumState(
    state.lengthM,
    state.releaseDeg,
    state.gravity,
    state.simTime,
  );
  const col = computeCollisionStats(state);

  if (kind === "mode_is") {
    return state.mode === rawArg;
  }

  if (kind === "angle_near" && rawArg) {
    const [target, tol] = rawArg.split(",").map(Number);
    return Math.abs(state.angleDeg - target) <= (Number.isNaN(tol) ? 5 : tol);
  }

  if (kind === "range_gte") return proj.range >= Number(rawArg);
  if (kind === "gravity_lte") return state.gravity <= Number(rawArg);
  if (kind === "length_gte") return state.lengthM >= Number(rawArg);
  if (kind === "period_gte") return pend.period >= Number(rawArg);

  if (kind === "phase_near" && rawArg) {
    const [target, tol] = rawArg.split(",").map(Number);
    const tolerance = Number.isNaN(tol) ? 15 : tol;
    const diff = Math.abs((((state.phaseDeg - target) % 360) + 540) % 360 - 180);
    return diff <= tolerance;
  }

  if (kind === "freq_match") return Math.abs(state.freq1 - state.freq2) <= 0.1;
  if (kind === "time_gt") return state.simTime > Number(rawArg);

  // Collision conditions
  if (kind === "restitution_near" && rawArg) {
    const [target, tol] = rawArg.split(",").map(Number);
    return Math.abs((state.restitution ?? 1) - target) <= (Number.isNaN(tol) ? 0.05 : tol);
  }
  if (kind === "restitution_gte") return (state.restitution ?? 1) >= Number(rawArg);
  if (kind === "restitution_lte") return (state.restitution ?? 1) <= Number(rawArg);
  if (kind === "collision_dim_is") return col.dim === rawArg;
  if (kind === "kinetic_loss_gte") return col.keLost >= Number(rawArg);
  if (kind === "kinetic_loss_lte") return col.keLost <= Number(rawArg);
  if (kind === "kinetic_energy_conserved") return col.keLost <= Math.max(0.01, Number(rawArg) || 0.01);
  if (kind === "momentum_conserved") {
    const tol = Math.max(0.01, Number(rawArg) || 0.05);
    return col.momentumError <= tol;
  }
  if (kind === "mass_total_gte") return col.m1 + col.m2 >= Number(rawArg);
  if (kind === "final_speed1_gte") return col.v1Speed >= Number(rawArg);
  if (kind === "final_speed2_gte") return col.v2Speed >= Number(rawArg);
  if (kind === "ke_after_gte") return col.keAfter >= Number(rawArg);
  if (kind === "elastic_collision") return col.e >= 0.999;
  if (kind === "inelastic_collision") return col.e <= 0.5;

  return false;
}
