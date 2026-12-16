import {
  computeCollisionStats,
  computePendulumState,
  computeProjectileStats,
  type PhysicsLabState,
} from "./physics-conditions.ts";

interface PhysicsMotionCanvasProps {
  state: PhysicsLabState;
}

export function PhysicsMotionCanvas({ state }: PhysicsMotionCanvasProps) {
  if (state.mode === "projectile") {
    const { vx, vy0, flightTime, maxHeight, range } = computeProjectileStats(
      state.speed,
      state.angleDeg,
      state.gravity,
    );
    const tClamped = Math.min(state.simTime, flightTime);
    const currX = vx * tClamped;
    const currY = Math.max(0, vy0 * tClamped - 0.5 * state.gravity * tClamped * tClamped);
    const currVy = vy0 - state.gravity * tClamped;

    // Fit nicely inside viewport with generous scale
    const maxWorldX = Math.max(120, range * 1.15);
    const maxWorldY = Math.max(45, maxHeight * 1.3);
    const originX = 75;
    const groundY = 390;
    const plotW = 850;
    const plotH = 310;
    const scaleX = plotW / maxWorldX;
    const scaleY = plotH / maxWorldY;
    const scale = Math.min(scaleX, scaleY);

    const toSvgX = (wx: number) => originX + wx * scale;
    const toSvgY = (wy: number) => groundY - wy * scale;

    // Sample full parabolic trajectory
    const trajPoints: string[] = [];
    const samples = 48;
    for (let i = 0; i <= samples; i++) {
      const t = (flightTime * i) / samples;
      const x = vx * t;
      const y = Math.max(0, vy0 * t - 0.5 * state.gravity * t * t);
      trajPoints.push(`${toSvgX(x).toFixed(1)},${toSvgY(y).toFixed(1)}`);
    }

    const ballX = toSvgX(currX);
    const ballY = toSvgY(currY);
    const apexX = toSvgX(range / 2);
    const apexY = toSvgY(maxHeight);

    const vxVecLen = Math.min(90, vx * 2.2);
    const vyVecLen = Math.max(-90, Math.min(90, currVy * 2.2));

    return (
      <div className="border border-slate-200 rounded-xl bg-white p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-slate-800">
            Projectile Trajectory (v₀ = {state.speed} m/s, θ = {state.angleDeg}°, g = {state.gravity.toFixed(1)} m/s²)
          </span>
          <span className="font-mono text-slate-600 tabular-nums">
            t = {tClamped.toFixed(2)}s / {flightTime.toFixed(2)}s
          </span>
        </div>

        <svg
          viewBox="0 0 1000 460"
          className="w-full h-auto rounded-lg border border-slate-100 bg-[#FAFBFD]"
          role="img"
          aria-label="Projectile motion trajectory diagram"
        >
          {/* Distance Grid Markers */}
          {[0.25, 0.5, 0.75, 1].map((frac) => {
            const gx = originX + plotW * frac;
            const meters = (maxWorldX * frac).toFixed(0);
            return (
              <g key={frac}>
                <line
                  x1={gx}
                  y1={60}
                  x2={gx}
                  y2={groundY}
                  stroke="#E2E8F0"
                  strokeDasharray="4 4"
                />
                <text
                  x={gx}
                  y={groundY + 20}
                  textAnchor="middle"
                  className="fill-slate-400 text-[11px] font-mono"
                >
                  {meters}m
                </text>
              </g>
            );
          })}

          {/* Ground Horizon */}
          <line x1={40} y1={groundY} x2={960} y2={groundY} stroke="#334155" strokeWidth={2} />

          {/* Parabolic Path */}
          <polyline
            fill="none"
            stroke="#0284C7"
            strokeWidth={2.5}
            strokeDasharray="6 4"
            points={trajPoints.join(" ")}
          />

          {/* Apex Marker */}
          <circle cx={apexX} cy={apexY} r={4} fill="#059669" />
          <text
            x={apexX}
            y={Math.max(24, apexY - 12)}
            textAnchor="middle"
            className="fill-emerald-700 text-[12px] font-mono font-semibold"
          >
            Peak H = {maxHeight.toFixed(1)}m
          </text>

          {/* Range Endpoint Marker */}
          <circle cx={toSvgX(range)} cy={groundY} r={5} fill="#0284C7" />
          <text
            x={Math.min(920, toSvgX(range))}
            y={groundY + 38}
            textAnchor="middle"
            className="fill-sky-700 text-[12px] font-mono font-semibold"
          >
            Range = {range.toFixed(1)}m
          </text>

          {/* Velocity Component Vectors on Active Projectile */}
          <line
            x1={ballX}
            y1={ballY}
            x2={ballX + vxVecLen}
            y2={ballY}
            stroke="#059669"
            strokeWidth={2.5}
          />
          <line
            x1={ballX}
            y1={ballY}
            x2={ballX}
            y2={ballY - vyVecLen}
            stroke="#D97706"
            strokeWidth={2.5}
          />

          {/* Projectile Mass */}
          <circle cx={ballX} cy={ballY} r={9} fill="#0F172A" stroke="#FFFFFF" strokeWidth={2} />
        </svg>

        <div className="grid grid-cols-3 gap-3 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-lg p-3">
          <div>
            <div className="text-slate-500 font-sans">Horizontal vₓ (constant)</div>
            <div className="font-semibold text-emerald-700">{vx.toFixed(2)} m/s</div>
          </div>
          <div>
            <div className="text-slate-500 font-sans">Instant vᵧ(t)</div>
            <div className="font-semibold text-amber-700">{currVy.toFixed(2)} m/s</div>
          </div>
          <div>
            <div className="text-slate-500 font-sans">Total Range (R)</div>
            <div className="font-semibold text-sky-700">{range.toFixed(2)} m</div>
          </div>
        </div>
      </div>
    );
  }

  if (state.mode === "pendulum") {
    const { period, thetaRad, thetaDeg, peRatio, keRatio } = computePendulumState(
      state.lengthM,
      state.releaseDeg,
      state.gravity,
      state.simTime,
    );

    const pivotX = 330;
    const pivotY = 65;
    const rodPixels = 100 + state.lengthM * 55;
    const bobX = pivotX + rodPixels * Math.sin(thetaRad);
    const bobY = pivotY + rodPixels * Math.cos(thetaRad);

    const maxRad = (state.releaseDeg * Math.PI) / 180;
    const leftArcX = pivotX - rodPixels * Math.sin(maxRad);
    const leftArcY = pivotY + rodPixels * Math.cos(maxRad);
    const rightArcX = pivotX + rodPixels * Math.sin(maxRad);
    const rightArcY = pivotY + rodPixels * Math.cos(maxRad);

    const peBarHeight = Math.round(peRatio * 220);
    const keBarHeight = Math.round(keRatio * 220);

    return (
      <div className="border border-slate-200 rounded-xl bg-white p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-slate-800">
            Simple Pendulum (L = {state.lengthM.toFixed(1)} m, g = {state.gravity.toFixed(1)} m/s²)
          </span>
          <span className="font-mono text-slate-600 tabular-nums">
            Period T = {period.toFixed(2)}s · θ = {thetaDeg.toFixed(1)}°
          </span>
        </div>

        <svg
          viewBox="0 0 1000 440"
          className="w-full h-auto rounded-lg border border-slate-100 bg-[#FAFBFD]"
          role="img"
          aria-label="Pendulum swing and mechanical energy conservation bars"
        >
          {/* Pivot Support */}
          <line x1={230} y1={pivotY} x2={430} y2={pivotY} stroke="#334155" strokeWidth={4} />
          <line
            x1={pivotX}
            y1={pivotY}
            x2={pivotX}
            y2={pivotY + rodPixels + 25}
            stroke="#CBD5E1"
            strokeDasharray="5 5"
          />

          {/* Swing Arc */}
          <path
            d={`M ${leftArcX.toFixed(1)} ${leftArcY.toFixed(1)} A ${rodPixels} ${rodPixels} 0 0 0 ${rightArcX.toFixed(1)} ${rightArcY.toFixed(1)}`}
            fill="none"
            stroke="#94A3B8"
            strokeWidth={1.5}
            strokeDasharray="4 4"
          />

          {/* Rod & Bob */}
          <line x1={pivotX} y1={pivotY} x2={bobX} y2={bobY} stroke="#0F172A" strokeWidth={3} />
          <circle cx={pivotX} cy={pivotY} r={6} fill="#334155" />
          <circle cx={bobX} cy={bobY} r={20} fill="#0284C7" stroke="#0F172A" strokeWidth={2.5} />

          {/* Energy Conservation Panel */}
          <line x1={600} y1={50} x2={600} y2={390} stroke="#E2E8F0" strokeWidth={1} />
          <text x={785} y={70} textAnchor="middle" className="fill-slate-800 text-[14px] font-semibold">
            Mechanical Energy Exchange
          </text>

          {/* Baseline */}
          <line x1={650} y1={340} x2={920} y2={340} stroke="#64748B" strokeWidth={2} />

          {/* Potential Energy Bar */}
          <rect
            x={680}
            y={340 - peBarHeight}
            width={70}
            height={peBarHeight}
            rx={6}
            fill="#D97706"
          />
          <text x={715} y={365} textAnchor="middle" className="fill-slate-700 text-[12px] font-semibold">
            PE (Height)
          </text>
          <text
            x={715}
            y={330 - peBarHeight}
            textAnchor="middle"
            className="fill-amber-700 text-[12px] font-mono font-semibold"
          >
            {Math.round(peRatio * 100)}%
          </text>

          {/* Kinetic Energy Bar */}
          <rect
            x={800}
            y={340 - keBarHeight}
            width={70}
            height={keBarHeight}
            rx={6}
            fill="#059669"
          />
          <text x={835} y={365} textAnchor="middle" className="fill-slate-700 text-[12px] font-semibold">
            KE (Speed)
          </text>
          <text
            x={835}
            y={330 - keBarHeight}
            textAnchor="middle"
            className="fill-emerald-700 text-[12px] font-mono font-semibold"
          >
            {Math.round(keRatio * 100)}%
          </text>
        </svg>
      </div>
    );
  }

  if (state.mode === "collisions") {
    const col = computeCollisionStats(state);
    const scale = 35;
    const cx = 500;
    const cy = 150;
    return (
      <div className="border border-slate-200 rounded-xl bg-white p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-slate-800">
            {col.dim === "2d" ? "2D Oblique" : "1D"} Collision (m₁={col.m1.toFixed(1)}kg, m₂={col.m2.toFixed(1)}kg, e={col.e.toFixed(2)})
          </span>
          <span className="font-mono text-slate-600 tabular-nums">
            p = {col.pBefore.toFixed(2)} → {col.pAfter.toFixed(2)} kg·m/s
          </span>
        </div>
        <svg viewBox="0 0 1000 360" className="w-full h-auto rounded-lg border border-slate-100 bg-[#FAFBFD]" role="img" aria-label="Collision momentum vectors and energy bars">
          <line x1={60} y1={cy} x2={940} y2={cy} stroke="#CBD5E1" strokeDasharray="4 4" />
          <line x1={cx} y1={30} x2={cx} y2={280} stroke="#E2E8F0" />
          <circle cx={cx - 120 - (col.u1 >= 0 ? 0 : 20)} cy={cy - 60} r={18 + col.m1 * 2} fill="#0284C7" fillOpacity={0.75} stroke="#0F172A" />
          <text x={cx - 120} y={cy - 30} textAnchor="middle" className="fill-slate-700 text-[12px] font-mono">m₁ u₁={col.u1}</text>
          <circle cx={cx + 120} cy={cy + 50} r={18 + col.m2 * 2} fill="#D97706" fillOpacity={0.75} stroke="#0F172A" />
          <text x={cx + 120} y={cy + 90} textAnchor="middle" className="fill-slate-700 text-[12px] font-mono">m₂ u₂={col.u2}</text>
          <line x1={cx} y1={cy} x2={cx + col.v1x * scale} y2={cy - col.v1y * scale} stroke="#0284C7" strokeWidth={4} markerEnd="url(#coll-arrow-1)" />
          <line x1={cx} y1={cy} x2={cx + col.v2x * scale} y2={cy - col.v2y * scale} stroke="#D97706" strokeWidth={4} markerEnd="url(#coll-arrow-2)" />
          <defs>
            <marker id="coll-arrow-1" markerWidth="8" markerHeight="8" refX="4" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 Z" fill="#0284C7" /></marker>
            <marker id="coll-arrow-2" markerWidth="8" markerHeight="8" refX="4" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 Z" fill="#D97706" /></marker>
          </defs>
          <text x={80} y={30} className="fill-slate-700 text-[13px] font-semibold">Momentum (kg·m/s)</text>
          <rect x={90} y={230} width={140} height={24} fill="#94A3B8" rx={4} />
          <rect x={90} y={262} width={140} height={24} fill="#0F172A" rx={4} />
          <text x={245} y={247} className="fill-slate-600 text-[12px] font-mono">before {col.pBefore.toFixed(2)}</text>
          <text x={245} y={279} className="fill-slate-900 text-[12px] font-mono">after {col.pAfter.toFixed(2)}</text>
          <text x={560} y={30} className="fill-slate-700 text-[13px] font-semibold">Kinetic Energy (J)</text>
          <rect x={590} y={230} width={140} height={24} fill="#94A3B8" rx={4} />
          <rect x={590} y={262} width={140} height={24} fill="#059669" rx={4} />
          <text x={745} y={247} className="fill-slate-600 text-[12px] font-mono">before {col.keBefore.toFixed(2)}</text>
          <text x={745} y={279} className="fill-slate-900 text-[12px] font-mono">after {col.keAfter.toFixed(2)}</text>
        </svg>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-lg p-3">
          <div><div className="text-slate-500 font-sans">v₁′ ({col.v1x.toFixed(2)}, {col.v1y.toFixed(2)})</div><div className="font-semibold text-sky-700">{col.v1Speed.toFixed(2)} m/s</div></div>
          <div><div className="text-slate-500 font-sans">v₂′ ({col.v2x.toFixed(2)}, {col.v2y.toFixed(2)})</div><div className="font-semibold text-amber-700">{col.v2Speed.toFixed(2)} m/s</div></div>
          <div><div className="text-slate-500 font-sans">Momentum Error</div><div className="font-semibold text-slate-800">{col.momentumError.toExponential(1)}</div></div>
          <div><div className="text-slate-500 font-sans">Kinetic Loss</div><div className="font-semibold text-emerald-700">{col.keLost.toFixed(2)} J</div></div>
        </div>
      </div>
    );
  }

  // Wave Interference Mode
  const w1Pts: string[] = [];
  const w2Pts: string[] = [];
  const sumPts: string[] = [];
  const phaseRad = (state.phaseDeg * Math.PI) / 180;
  const xStart = 60;
  const xEnd = 940;
  const midY = 230;
  const ampPx = 65;

  let maxSumAmp = 0;
  const samples = 120;
  for (let i = 0; i <= samples; i++) {
    const frac = i / samples;
    const x = xStart + frac * (xEnd - xStart);
    const theta = frac * Math.PI * 4;
    const y1 = Math.sin(state.freq1 * theta - state.simTime * 2);
    const y2 = Math.sin(state.freq2 * theta - state.simTime * 2 + phaseRad);
    const sum = y1 + y2;
    maxSumAmp = Math.max(maxSumAmp, Math.abs(sum));

    w1Pts.push(`${x.toFixed(1)},${(midY - y1 * ampPx).toFixed(1)}`);
    w2Pts.push(`${x.toFixed(1)},${(midY - y2 * ampPx).toFixed(1)}`);
    sumPts.push(`${x.toFixed(1)},${(midY - sum * ampPx).toFixed(1)}`);
  }

  const interferenceLabel =
    maxSumAmp < 0.35
      ? "Destructive Cancellation (Waves cancel flat)"
      : maxSumAmp > 1.85 && Math.abs(state.freq1 - state.freq2) < 0.1
        ? "Constructive Reinforcement (2x Amplitude)"
        : "Partial / Beat Interference";

  return (
    <div className="border border-slate-200 rounded-xl bg-white p-4 shadow-xs space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-slate-800">
          Wave Superposition: y₁ + y₂ (Phase φ = {state.phaseDeg}°)
        </span>
        <span className="font-mono text-sky-700 font-semibold">{interferenceLabel}</span>
      </div>

      <svg
        viewBox="0 0 1000 440"
        className="w-full h-auto rounded-lg border border-slate-100 bg-[#FAFBFD]"
        role="img"
        aria-label="Wave interference and superposition graph"
      >
        {/* Center Equilibrium Axis */}
        <line x1={xStart} y1={midY} x2={xEnd} y2={midY} stroke="#CBD5E1" strokeWidth={1.5} />

        {/* Wave 1 */}
        <polyline
          fill="none"
          stroke="#0284C7"
          strokeWidth={2}
          strokeDasharray="5 4"
          points={w1Pts.join(" ")}
        />
        {/* Wave 2 */}
        <polyline
          fill="none"
          stroke="#059669"
          strokeWidth={2}
          strokeDasharray="5 4"
          points={w2Pts.join(" ")}
        />
        {/* Resultant Sum */}
        <polyline fill="none" stroke="#0F172A" strokeWidth={3.5} points={sumPts.join(" ")} />

        {/* Legend */}
        <g transform="translate(70, 32)">
          <line x1={0} y1={8} x2={24} y2={8} stroke="#0284C7" strokeWidth={2} strokeDasharray="5 4" />
          <text x={32} y={12} className="fill-slate-700 text-[12px] font-mono">
            Wave 1 (f₁={state.freq1.toFixed(1)}Hz)
          </text>

          <line x1={220} y1={8} x2={244} y2={8} stroke="#059669" strokeWidth={2} strokeDasharray="5 4" />
          <text x={252} y={12} className="fill-slate-700 text-[12px] font-mono">
            Wave 2 (f₂={state.freq2.toFixed(1)}Hz, φ={state.phaseDeg}°)
          </text>

          <line x1={540} y1={8} x2={564} y2={8} stroke="#0F172A" strokeWidth={3.5} />
          <text x={572} y={12} className="fill-slate-900 text-[12px] font-semibold">
            Sum (y₁ + y₂)
          </text>
        </g>
      </svg>
    </div>
  );
}
