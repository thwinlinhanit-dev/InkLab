import {
  CALCULUS_X_MAX,
  CALCULUS_X_MIN,
  calcDerivative,
  calcExactIntegral,
  calcFunction,
  calcRiemannSum,
  type VisualMathState,
} from "./math-conditions.ts";

interface CalculusCanvasProps {
  state: Pick<VisualMathState, "curveA" | "pointX" | "rectangles">;
}

/** Derivative & integral explorer for f(x) = a*x^2 on [0, 2]. */
export function CalculusCanvas({ state }: CalculusCanvasProps) {
  const width = 640;
  const height = 360;
  const xMin = -0.3;
  const xMax = 2.4;
  const yMin = -2.2;
  const yMax = 4.6;
  const pad = 28;
  const plotW = width - pad * 2;
  const plotH = height - pad * 2;
  const toPxX = (x: number) => pad + ((x - xMin) / (xMax - xMin)) * plotW;
  const toPxY = (y: number) => pad + ((yMax - y) / (yMax - yMin)) * plotH;

  const curvePoints: Array<[number, number]> = [];
  for (let i = 0; i <= 120; i += 1) {
    const x = xMin + ((xMax - xMin) * i) / 120;
    const y = calcFunction(state, x);
    if (y >= yMin - 1 && y <= yMax + 2) {
      curvePoints.push([toPxX(x), toPxY(Math.min(yMax + 1, Math.max(yMin - 1, y)))]);
    }
  }
  const curvePath = curvePoints
    .map(([px, py], idx) => `${idx === 0 ? "M" : "L"} ${px.toFixed(1)} ${py.toFixed(1)}`)
    .join(" ");

  const n = Math.max(1, Math.min(64, Math.round(state.rectangles)));
  const dx = (CALCULUS_X_MAX - CALCULUS_X_MIN) / n;
  const rects: Array<{ x: number; y: number; w: number; h: number; key: number }> = [];
  for (let i = 0; i < n; i += 1) {
    const x0 = CALCULUS_X_MIN + i * dx;
    const x1 = x0 + dx;
    const value = calcFunction(state, x1);
    const top = Math.min(yMax, Math.max(yMin, value));
    const bottom = 0;
    const yTop = toPxY(top);
    const yBottom = toPxY(bottom);
    rects.push({
      key: i,
      x: toPxX(x0),
      y: Math.min(yTop, yBottom),
      w: Math.max(1, toPxX(x1) - toPxX(x0)),
      h: Math.abs(yBottom - yTop),
    });
  }

  const pointX = state.pointX;
  const pointY = calcFunction(state, pointX);
  const slope = calcDerivative(state, pointX);
  const px = toPxX(pointX);
  const py = toPxY(pointY);
  const tangentSpan = 0.55;
  const tx1 = pointX - tangentSpan;
  const tx2 = pointX + tangentSpan;
  const ty1 = pointY - slope * tangentSpan;
  const ty2 = pointY + slope * tangentSpan;

  const approx = calcRiemannSum(state);
  const exact = calcExactIntegral(state);

  const yTicks = [-2, -1, 0, 1, 2, 3, 4];
  const xTicks = [0, 0.5, 1, 1.5, 2];

  return (
    <div className="space-y-3">
      <div className="border border-slate-200 rounded-xl bg-white p-3 overflow-hidden">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto max-h-[340px]"
          role="img"
          aria-label={`Calculus explorer for f(x) = ${state.curveA.toFixed(1)}x^2 with ${n} Riemann rectangles`}
        >
          {/* Grid */}
          {xTicks.map((x) => (
            <line
              key={`gx-${x}`}
              x1={toPxX(x)}
              y1={pad}
              x2={toPxX(x)}
              y2={height - pad}
              stroke="#f1f5f9"
              strokeWidth={1}
            />
          ))}
          {yTicks.map((y) => (
            <line
              key={`gy-${y}`}
              x1={pad}
              y1={toPxY(y)}
              x2={width - pad}
              y2={toPxY(y)}
              stroke="#f1f5f9"
              strokeWidth={1}
            />
          ))}

          {/* Axes */}
          <line x1={pad} y1={toPxY(0)} x2={width - pad} y2={toPxY(0)} stroke="#94a3b8" strokeWidth={1.5} />
          <line x1={toPxX(0)} y1={pad} x2={toPxX(0)} y2={height - pad} stroke="#94a3b8" strokeWidth={1.5} />

          {/* Axis labels */}
          {xTicks.map((x) => (
            <text
              key={`lx-${x}`}
              x={toPxX(x)}
              y={toPxY(0) + 15}
              textAnchor="middle"
              fontSize="10"
              fill="#64748b"
            >
              {x}
            </text>
          ))}
          {yTicks.map((y) => (
            <text
              key={`ly-${y}`}
              x={toPxX(0) - 6}
              y={toPxY(y) + 3}
              textAnchor="end"
              fontSize="10"
              fill="#64748b"
            >
              {y}
            </text>
          ))}

          {/* Riemann rectangles */}
          {rects.map((r) => (
            <rect
              key={r.key}
              x={r.x}
              y={r.y}
              width={r.w}
              height={r.h}
              fill={state.curveA >= 0 ? "#38bdf8" : "#fca5a5"}
              fillOpacity={n > 24 ? 0.22 : 0.3}
              stroke="#0284c7"
              strokeOpacity={n > 24 ? 0.25 : 0.55}
              strokeWidth={n > 24 ? 0.5 : 1}
            />
          ))}

          {/* Curve f(x) */}
          <path d={curvePath} fill="none" stroke="#7c3aed" strokeWidth={3} />

          {/* Tangent line at pointX */}
          {Number.isFinite(py) ? (
            <line
              x1={toPxX(tx1)}
              y1={toPxY(ty1)}
              x2={toPxX(tx2)}
              y2={toPxY(ty2)}
              stroke="#f59e0b"
              strokeWidth={2.4}
              strokeDasharray="6 4"
            />
          ) : null}

          {/* Point marker */}
          {py >= pad - 20 && py <= height - pad + 20 ? (
            <>
              <line x1={px} y1={toPxY(0)} x2={px} y2={py} stroke="#f59e0b" strokeWidth={1.2} strokeDasharray="3 3" />
              <circle cx={px} cy={py} r={5.5} fill="#f59e0b" stroke="#ffffff" strokeWidth={2} />
              <text x={px + 9} y={py - 9} fontSize="11" fontWeight="600" fill="#92400e">
                f({pointX.toFixed(2)}) = {pointY.toFixed(2)}
              </text>
            </>
          ) : null}

          <text x={width - pad} y={pad + 12} textAnchor="end" fontSize="11" fill="#64748b">
            shaded area = ∫₀² f(x) dx
          </text>
        </svg>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
        <div className="border border-violet-200 rounded-lg bg-violet-50 px-3 py-2">
          <div className="text-[11px] text-violet-700">f(x) = {state.curveA.toFixed(1)}x²</div>
          <div className="font-mono text-sm font-semibold text-violet-950 tabular-nums">
            f({pointX.toFixed(2)}) = {pointY.toFixed(3)}
          </div>
        </div>
        <div className="border border-amber-200 rounded-lg bg-amber-50 px-3 py-2">
          <div className="text-[11px] text-amber-700">Tangent slope f&apos;(x) = 2ax</div>
          <div className="font-mono text-lg font-semibold text-amber-950 tabular-nums">
            {slope.toFixed(3)}
          </div>
        </div>
        <div className="border border-sky-200 rounded-lg bg-sky-50 px-3 py-2">
          <div className="text-[11px] text-sky-700">Riemann sum (n={n})</div>
          <div className="font-mono text-sm font-semibold text-sky-950 tabular-nums">
            {approx.toFixed(4)}
          </div>
        </div>
        <div className="border border-emerald-200 rounded-lg bg-emerald-50 px-3 py-2">
          <div className="text-[11px] text-emerald-700">Exact integral</div>
          <div className="font-mono text-sm font-semibold text-emerald-950 tabular-nums">
            {exact.toFixed(4)}
            <span className="ml-1 text-[10px] font-normal text-emerald-700">
              err {Math.abs(approx - exact).toFixed(4)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
