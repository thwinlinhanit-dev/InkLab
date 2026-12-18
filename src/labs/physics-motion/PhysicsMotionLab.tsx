import { useCallback, useEffect, useImperativeHandle, useState, type Ref } from "react";
import { CheckCircle2, Pause, Play, RotateCcw } from "lucide-react";
import type { Topic } from "../../curriculum/schema.ts";
import type { LabController, LabStateSnapshot } from "../registry.ts";
import { PhysicsMotionCanvas } from "./PhysicsMotionCanvas.tsx";
import {
  computeCollisionStats,
  computePendulumState,
  computeProjectileStats,
  evaluatePhysicsCondition,
  type PhysicsLabMode,
  type PhysicsLabState,
} from "./physics-conditions.ts";

interface PhysicsMotionLabProps {
  topic: Topic;
  ref?: Ref<LabController>;
  onStateChange?: (snapshot: LabStateSnapshot) => void;
}

function createInitialPhysicsState(cfg: Record<string, unknown>): PhysicsLabState {
  const mode: PhysicsLabMode =
    cfg.mode === "pendulum" || cfg.mode === "waves" || cfg.mode === "collisions"
      ? cfg.mode
      : "projectile";
  return {
    mode,
    speed: typeof cfg.speed === "number" ? cfg.speed : 28,
    angleDeg: typeof cfg.angleDeg === "number" ? cfg.angleDeg : 25,
    gravity: typeof cfg.gravity === "number" ? cfg.gravity : 9.8,
    lengthM: typeof cfg.lengthM === "number" ? cfg.lengthM : 1.5,
    releaseDeg: typeof cfg.releaseDeg === "number" ? cfg.releaseDeg : 35,
    freq1: typeof cfg.freq1 === "number" ? cfg.freq1 : 1.0,
    freq2: typeof cfg.freq2 === "number" ? cfg.freq2 : 1.0,
    phaseDeg: typeof cfg.phaseDeg === "number" ? cfg.phaseDeg : 45,
    simTime: 0.4,
    m1: typeof cfg.m1 === "number" ? cfg.m1 : 2,
    m2: typeof cfg.m2 === "number" ? cfg.m2 : 3,
    u1: typeof cfg.u1 === "number" ? cfg.u1 : 4,
    u2: typeof cfg.u2 === "number" ? cfg.u2 : -1,
    restitution: typeof cfg.restitution === "number" ? cfg.restitution : 1,
    collisionDim: cfg.collisionDim === "2d" ? "2d" : "1d",
    collisionAngleDeg: typeof cfg.collisionAngleDeg === "number" ? cfg.collisionAngleDeg : 0,
  };
}

export function PhysicsMotionLab({ topic, ref, onStateChange }: PhysicsMotionLabProps) {
  const [state, setState] = useState<PhysicsLabState>(() =>
    createInitialPhysicsState(topic.initialLabConfig ?? {}),
  );
  const [isPlaying, setIsPlaying] = useState(false);
  const [lastAction, setLastAction] = useState("loaded_topic");

  useEffect(() => {
    setState(createInitialPhysicsState(topic.initialLabConfig ?? {}));
    setIsPlaying(false);
    setLastAction("loaded_topic");
  }, [topic.id, topic.initialLabConfig]);

  // Animation loop when Play is active
  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    let prevTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - prevTs) / 1000);
      prevTs = now;
      setState((prev) => {
        if (prev.mode === "projectile") {
          const { flightTime } = computeProjectileStats(prev.speed, prev.angleDeg, prev.gravity);
          const nextT = prev.simTime + dt;
          if (nextT >= flightTime) {
            setIsPlaying(false);
            return { ...prev, simTime: flightTime };
          }
          return { ...prev, simTime: nextT };
        }
        return { ...prev, simTime: prev.simTime + dt };
      });
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying]);

  const buildSnapshot = useCallback((): LabStateSnapshot => {
    let summaryText = "";
    if (state.mode === "projectile") {
      const stats = computeProjectileStats(state.speed, state.angleDeg, state.gravity);
      summaryText = `Projectile mode: v0=${state.speed} m/s, angle=${state.angleDeg} deg, g=${state.gravity.toFixed(1)} m/s^2, Range=${stats.range.toFixed(1)}m, Peak=${stats.maxHeight.toFixed(1)}m.`;
    } else if (state.mode === "pendulum") {
      const pend = computePendulumState(
        state.lengthM,
        state.releaseDeg,
        state.gravity,
        state.simTime,
      );
      summaryText = `Pendulum mode: L=${state.lengthM.toFixed(1)}m, g=${state.gravity.toFixed(1)} m/s^2, Period T=${pend.period.toFixed(2)}s, PE=${Math.round(pend.peRatio * 100)}%, KE=${Math.round(pend.keRatio * 100)}%.`;
    } else if (state.mode === "waves") {
      summaryText = `Waves mode: f1=${state.freq1.toFixed(1)}Hz, f2=${state.freq2.toFixed(1)}Hz, phase=${state.phaseDeg} deg.`;
    } else {
      const col = computeCollisionStats(state);
      summaryText = `Collisions mode (${col.dim}): m1=${col.m1.toFixed(1)}kg, m2=${col.m2.toFixed(1)}kg, e=${col.e.toFixed(2)}, v1'=${col.v1Speed.toFixed(2)} m/s, v2'=${col.v2Speed.toFixed(2)} m/s. Momentum=${col.pAfter.toFixed(2)} (before ${col.pBefore.toFixed(2)}), KE lost=${col.keLost.toFixed(2)} J.`;
    }
    return {
      labId: "physics-motion",
      summaryText,
      structuredState: { ...state },
      lastUserAction: lastAction,
      error: null,
    };
  }, [lastAction, state]);

  useEffect(() => {
    onStateChange?.(buildSnapshot());
  }, [buildSnapshot, onStateChange]);

  useImperativeHandle(
    ref,
    () => ({
      executeCommand(action: string, payload: Record<string, unknown>) {
        setLastAction(`labCommand:${action}`);
        setState((prev) => {
          if (action === "set_mode" && typeof payload.mode === "string") {
            if (
              payload.mode === "projectile" ||
              payload.mode === "pendulum" ||
              payload.mode === "waves" ||
              payload.mode === "collisions"
            ) {
              return { ...prev, mode: payload.mode, simTime: 0.4 };
            }
          }
          if (action === "restore_snapshot") {
            const snapshotPayload =
              payload.snapshot && typeof payload.snapshot === "object"
                ? (payload.snapshot as { structuredState?: Record<string, unknown> })
                : null;
            const restored = snapshotPayload?.structuredState ?? payload;
            return { ...prev, ...(restored as Partial<PhysicsLabState>) };
          }
          if (action === "set_masses") {
            return {
              ...prev,
              m1:
                typeof payload.m1 === "number"
                  ? Math.max(0.5, Math.min(20, payload.m1))
                  : prev.m1,
              m2:
                typeof payload.m2 === "number"
                  ? Math.max(0.5, Math.min(20, payload.m2))
                  : prev.m2,
            };
          }
          if (action === "set_restitution" && typeof payload.restitution === "number") {
            return { ...prev, restitution: Math.max(0, Math.min(1, payload.restitution)) };
          }
          if (action === "set_velocities") {
            return {
              ...prev,
              u1:
                typeof payload.u1 === "number"
                  ? Math.max(-15, Math.min(15, payload.u1))
                  : prev.u1,
              u2:
                typeof payload.u2 === "number"
                  ? Math.max(-15, Math.min(15, payload.u2))
                  : prev.u2,
            };
          }
          if (action === "set_collision_dim" && typeof payload.dim === "string") {
            return { ...prev, collisionDim: payload.dim === "2d" ? "2d" : "1d" };
          }
          if (action === "set_collision_angle" && typeof payload.angleDeg === "number") {
            return { ...prev, collisionAngleDeg: Math.max(0, Math.min(90, payload.angleDeg)) };
          }
          if (action === "set_speed" && typeof payload.speed === "number") {
            return { ...prev, speed: Math.max(5, Math.min(45, payload.speed)) };
          }
          if (action === "set_angle" && typeof payload.angleDeg === "number") {
            return { ...prev, angleDeg: Math.max(10, Math.min(85, payload.angleDeg)) };
          }
          if (action === "set_gravity" && typeof payload.gravity === "number") {
            return { ...prev, gravity: Math.max(1.5, Math.min(25, payload.gravity)) };
          }
          if (action === "set_length" && typeof payload.lengthM === "number") {
            return { ...prev, lengthM: Math.max(0.5, Math.min(4, payload.lengthM)) };
          }
          if (action === "set_phase" && typeof payload.phaseDeg === "number") {
            return { ...prev, phaseDeg: Math.max(0, Math.min(360, payload.phaseDeg)) };
          }
          if (action === "set_time" && typeof payload.simTime === "number") {
            return { ...prev, simTime: Math.max(0, payload.simTime) };
          }
          return prev;
        });
      },
      getSnapshot: buildSnapshot,
      checkCondition(expectedCondition: string) {
        return evaluatePhysicsCondition(state, expectedCondition);
      },
    }),
    [buildSnapshot, state],
  );

  const resetLab = () => {
    setIsPlaying(false);
    setState(createInitialPhysicsState(topic.initialLabConfig ?? {}));
    setLastAction("reset");
  };

  return (
    <div className="flex flex-col gap-4 w-full">
      {/* Mode Switcher & Playback */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(
            [
              { id: "projectile", label: "Projectile" },
              { id: "pendulum", label: "Pendulum" },
              { id: "waves", label: "Wave Interference" },
              { id: "collisions", label: "Collisions" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setState((s) => ({ ...s, mode: tab.id, simTime: 0.4 }));
                setLastAction(`switch_mode:${tab.id}`);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                state.mode === tab.id
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (!isPlaying && state.mode === "projectile") {
                const { flightTime } = computeProjectileStats(
                  state.speed,
                  state.angleDeg,
                  state.gravity,
                );
                if (state.simTime >= flightTime - 0.05) {
                  setState((s) => ({ ...s, simTime: 0 }));
                }
              }
              setIsPlaying((p) => !p);
              setLastAction(isPlaying ? "pause_motion" : "play_motion");
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 whitespace-nowrap"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {isPlaying ? "Pause" : "Animate"}
          </button>
          <button
            type="button"
            onClick={resetLab}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
        </div>
      </div>

      {/* Live Physics Canvas */}
      <PhysicsMotionCanvas state={state} />

      {/* Exploration Presets */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-slate-500">Presets:</span>
        {state.mode === "projectile" ? (
          <>
            {[
              { label: "45° Max Range", speed: 30, angleDeg: 45, gravity: 9.8 },
              { label: "Moon Gravity (1.62)", speed: 25, angleDeg: 45, gravity: 1.6 },
              { label: "High Arc (75°)", speed: 32, angleDeg: 75, gravity: 9.8 },
            ].map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setState((s) => ({
                    ...s,
                    speed: p.speed,
                    angleDeg: p.angleDeg,
                    gravity: p.gravity,
                    simTime: 0.4,
                  }));
                  setLastAction(`preset:${p.label}`);
                }}
                className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                {p.label}
              </button>
            ))}
          </>
        ) : state.mode === "pendulum" ? (
          <>
            {[
              { label: "1.0m Standard", lengthM: 1.0, releaseDeg: 30, gravity: 9.8 },
              { label: "3.5m Slow Swing", lengthM: 3.5, releaseDeg: 40, gravity: 9.8 },
              { label: "Moon Pendulum", lengthM: 2.0, releaseDeg: 35, gravity: 1.6 },
            ].map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setState((s) => ({
                    ...s,
                    lengthM: p.lengthM,
                    releaseDeg: p.releaseDeg,
                    gravity: p.gravity,
                    simTime: 0,
                  }));
                  setLastAction(`preset:${p.label}`);
                }}
                className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                {p.label}
              </button>
            ))}
          </>
        ) : state.mode === "waves" ? (
          <>
            {[
              { label: "Constructive (0°)", freq1: 1.0, freq2: 1.0, phaseDeg: 0 },
              { label: "Cancel Out (180°)", freq1: 1.0, freq2: 1.0, phaseDeg: 180 },
              { label: "Beat Pattern", freq1: 1.5, freq2: 1.0, phaseDeg: 0 },
            ].map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setState((s) => ({
                    ...s,
                    freq1: p.freq1,
                    freq2: p.freq2,
                    phaseDeg: p.phaseDeg,
                  }));
                  setLastAction(`preset:${p.label}`);
                }}
                className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                {p.label}
              </button>
            ))}
          </>
        ) : (
          <>
            {[
              { label: "Elastic (e=1)", restitution: 1, collisionDim: "1d" as const, collisionAngleDeg: 0 },
              { label: "Perfectly Inelastic (e=0)", restitution: 0, collisionDim: "1d" as const, collisionAngleDeg: 0 },
              { label: "2D Oblique (e=0.8, 30°)", restitution: 0.8, collisionDim: "2d" as const, collisionAngleDeg: 30 },
            ].map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setState((s) => ({
                    ...s,
                    restitution: p.restitution,
                    collisionDim: p.collisionDim,
                    collisionAngleDeg: p.collisionAngleDeg,
                  }));
                  setLastAction(`preset:${p.label}`);
                }}
                className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                {p.label}
              </button>
            ))}
          </>
        )}
      </div>

      {/* Parameter Sliders */}
      <div className="border border-slate-200 rounded-xl bg-white p-4 space-y-3">
        {state.mode === "projectile" ? (
          <>
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="phys-angle" className="font-medium text-slate-700">
                  Launch Angle (θ)
                </label>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {state.angleDeg}°
                </span>
              </div>
              <input
                id="phys-angle"
                type="range"
                min={10}
                max={85}
                step={1}
                value={state.angleDeg}
                onChange={(e) => {
                  setState((s) => ({ ...s, angleDeg: Number(e.target.value) }));
                  setLastAction("drag_angle");
                }}
                className="w-full min-h-9 cursor-pointer accent-sky-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="phys-speed" className="font-medium text-slate-700">
                  Launch Speed (v₀)
                </label>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {state.speed} m/s
                </span>
              </div>
              <input
                id="phys-speed"
                type="range"
                min={10}
                max={40}
                step={1}
                value={state.speed}
                onChange={(e) => {
                  setState((s) => ({ ...s, speed: Number(e.target.value) }));
                  setLastAction("drag_speed");
                }}
                className="w-full min-h-9 cursor-pointer accent-emerald-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="phys-gravity" className="font-medium text-slate-700">
                  Gravity (g)
                </label>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {state.gravity.toFixed(1)} m/s²
                </span>
              </div>
              <input
                id="phys-gravity"
                type="range"
                min={1.6}
                max={20}
                step={0.2}
                value={state.gravity}
                onChange={(e) => {
                  setState((s) => ({ ...s, gravity: Number(e.target.value) }));
                  setLastAction("drag_gravity");
                }}
                className="w-full min-h-9 cursor-pointer accent-amber-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              />
            </div>
          </>
        ) : state.mode === "pendulum" ? (
          <>
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="phys-length" className="font-medium text-slate-700">
                  Rod Length (L)
                </label>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {state.lengthM.toFixed(1)} m
                </span>
              </div>
              <input
                id="phys-length"
                type="range"
                min={0.5}
                max={4.0}
                step={0.1}
                value={state.lengthM}
                onChange={(e) => {
                  setState((s) => ({ ...s, lengthM: Number(e.target.value) }));
                  setLastAction("drag_length");
                }}
                className="w-full min-h-9 cursor-pointer accent-sky-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="phys-release" className="font-medium text-slate-700">
                  Release Amplitude (θ₀)
                </label>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {state.releaseDeg}°
                </span>
              </div>
              <input
                id="phys-release"
                type="range"
                min={5}
                max={60}
                step={1}
                value={state.releaseDeg}
                onChange={(e) => {
                  setState((s) => ({ ...s, releaseDeg: Number(e.target.value) }));
                  setLastAction("drag_release");
                }}
                className="w-full min-h-9 cursor-pointer accent-emerald-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="phys-pend-time" className="font-medium text-slate-700">
                  Time Scrub (t)
                </label>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {state.simTime.toFixed(2)} s
                </span>
              </div>
              <input
                id="phys-pend-time"
                type="range"
                min={0}
                max={6}
                step={0.05}
                value={state.simTime % 6}
                onChange={(e) => {
                  setIsPlaying(false);
                  setState((s) => ({ ...s, simTime: Number(e.target.value) }));
                  setLastAction("scrub_time");
                }}
                className="w-full accent-slate-700"
              />
            </div>
          </>
        ) : state.mode === "waves" ? (
          <>
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="phys-phase" className="font-medium text-slate-700">
                  Phase Shift (φ)
                </label>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {state.phaseDeg}°
                </span>
              </div>
              <input
                id="phys-phase"
                type="range"
                min={0}
                max={360}
                step={5}
                value={state.phaseDeg}
                onChange={(e) => {
                  setState((s) => ({ ...s, phaseDeg: Number(e.target.value) }));
                  setLastAction("drag_phase");
                }}
                className="w-full min-h-9 cursor-pointer accent-sky-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="phys-f2" className="font-medium text-slate-700">
                  Wave 2 Frequency (f₂)
                </label>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {state.freq2.toFixed(1)} Hz
                </span>
              </div>
              <input
                id="phys-f2"
                type="range"
                min={0.5}
                max={2.5}
                step={0.1}
                value={state.freq2}
                onChange={(e) => {
                  setState((s) => ({ ...s, freq2: Number(e.target.value) }));
                  setLastAction("drag_freq2");
                }}
                className="w-full min-h-9 cursor-pointer accent-emerald-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              />
            </div>
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: "1d" as const, label: "1D Collision" },
                  { id: "2d" as const, label: "2D Oblique" },
                ]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    setState((s) => ({ ...s, collisionDim: opt.id }))
                  }
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border whitespace-nowrap ${
                    (state.collisionDim ?? "1d") === opt.id
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            {[
              { id: "m1", label: "Mass 1 (m₁)", value: state.m1 ?? 2, min: 0.5, max: 10, step: 0.5, key: "m1" as const, unit: "kg" },
              { id: "m2", label: "Mass 2 (m₂)", value: state.m2 ?? 3, min: 0.5, max: 10, step: 0.5, key: "m2" as const, unit: "kg" },
              { id: "u1", label: "Initial Velocity 1 (u₁)", value: state.u1 ?? 4, min: -10, max: 10, step: 0.5, key: "u1" as const, unit: "m/s" },
              { id: "u2", label: "Initial Velocity 2 (u₂)", value: state.u2 ?? -1, min: -10, max: 10, step: 0.5, key: "u2" as const, unit: "m/s" },
              { id: "rest", label: "Coefficient of Restitution (e)", value: state.restitution ?? 1, min: 0, max: 1, step: 0.05, key: "restitution" as const, unit: "" },
              ...(state.collisionDim === "2d"
                ? [{ id: "cangle", label: "Impact Line Angle (θ)", value: state.collisionAngleDeg ?? 0, min: 0, max: 80, step: 5, key: "collisionAngleDeg" as const, unit: "°" }]
                : []),
            ].map((slider) => (
              <div key={slider.key} className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor={`phys-${slider.id}`} className="font-medium text-slate-700">
                    {slider.label}
                  </label>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {slider.value.toFixed(2)} {slider.unit}
                  </span>
                </div>
                <input
                  id={`phys-${slider.id}`}
                  type="range"
                  min={slider.min}
                  max={slider.max}
                  step={slider.step}
                  value={slider.value}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    setState((s) => ({ ...s, [slider.key]: next }));
                    setLastAction(`drag_${slider.key}`);
                  }}
                  className="w-full min-h-9 cursor-pointer accent-sky-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                />
              </div>
            ))}
          </>
        )}
      </div>

      {/* Local Quick Checks */}
      {topic.quickChecks && topic.quickChecks.length > 0 ? (
        <div className="border border-slate-200 rounded-xl bg-white p-3.5 space-y-2">
          <div className="text-xs font-semibold text-slate-700">Self-Check Milestones</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {topic.quickChecks.map((qc) => {
              const passed = evaluatePhysicsCondition(state, qc.expectedCondition);
              return (
                <div
                  key={qc.id}
                  className={`flex items-start gap-2 text-xs rounded-lg p-2 border ${
                    passed
                      ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                      : "border-slate-200 bg-slate-50 text-slate-700"
                  }`}
                >
                  <CheckCircle2
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      passed ? "text-success-700" : "text-slate-500"
                    }`}
                  />
                  <div>
                    <span className="font-medium">{qc.prompt}</span>
                    {passed ? (
                      <span className="ml-1.5 font-semibold text-emerald-700">Passed</span>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
