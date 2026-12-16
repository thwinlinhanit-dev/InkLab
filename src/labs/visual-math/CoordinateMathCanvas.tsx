import { evaluate } from "mathjs";
import type { VisualMathMode } from "./math-conditions.ts";

interface CoordinateMathCanvasProps {
  mode: Exclude<VisualMathMode, "circle-slice">;
  slope: number;
  intercept: number;
  angleDeg: number;
}

export function CoordinateMathCanvas({
  mode,
  slope,
  intercept,
  angleDeg,
}: CoordinateMathCanvasProps) {
  const width = 640;
  const height = 340;
  const cx = width / 2;
  const cy = height / 2;

  if (mode === "linear-slope") {
    const scale = 28; // pixels per unit
    const toPx = (x: number, y: number) => ({
      px: cx + x * scale,
      py: cy - y * scale,
    });

    const xMin = -10;
    const xMax = 10;
    const pStart = toPx(xMin, slope * xMin + intercept);
    const pEnd = toPx(xMax, slope * xMax + intercept);
    const pIntercept = toPx(0, intercept);
    const pRun = toPx(1, intercept);
    const pRise = toPx(1, intercept + slope);

    const xIntercept = slope !== 0 ? (-intercept / slope).toFixed(2) : "none";

    return (
      <div className="space-y-3">
        <div className="border border-slate-200 rounded-xl bg-white p-3 overflow-hidden">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-auto max-h-[310px]"
            role="img"
            aria-label={`Coordinate plane plotting y = ${slope}x + ${intercept}`}
          >
            {/* Grid lines */}
            {Array.from({ length: 21 }).map((_, idx) => {
              const unit = idx - 10;
              const gx = cx + unit * scale;
              const gy = cy - unit * scale;
              return (
                <g key={unit}>
                  <line x1={gx} y1={0} x2={gx} y2={height} stroke="#f1f5f9" strokeWidth={1} />
                  {Math.abs(unit) <= 5 ? (
                    <line x1={0} y1={gy} x2={width} y2={gy} stroke="#f1f5f9" strokeWidth={1} />
                  ) : null}
                </g>
              );
            })}

            {/* Axes */}
            <line x1={0} y1={cy} x2={width} y2={cy} stroke="#94a3b8" strokeWidth={1.5} />
            <line x1={cx} y1={0} x2={cx} y2={height} stroke="#94a3b8" strokeWidth={1.5} />

            {/* Rise over Run triangle from (0, b) to (1, b + m) */}
            <line
              x1={pIntercept.px}
              y1={pIntercept.py}
              x2={pRun.px}
              y2={pRun.py}
              stroke="#059669"
              strokeWidth={2}
              strokeDasharray="4 3"
            />
            <line
              x1={pRun.px}
              y1={pRun.py}
              x2={pRise.px}
              y2={pRise.py}
              stroke="#d97706"
              strokeWidth={2.2}
              strokeDasharray="4 3"
            />

            {/* Main Line y = mx + b */}
            <line
              x1={pStart.px}
              y1={pStart.py}
              x2={pEnd.px}
              y2={pEnd.py}
              stroke="#0284c7"
              strokeWidth={3}
            />

            {/* Y-Intercept Point */}
            <circle cx={pIntercept.px} cy={pIntercept.py} r={5.5} fill="#0284c7" stroke="#ffffff" strokeWidth={2} />
            <text
              x={pIntercept.px + 10}
              y={pIntercept.py - 8}
              fontSize="12"
              fontWeight="600"
              fill="#0f172a"
            >
              (0, {intercept.toFixed(1)})
            </text>
          </svg>
        </div>

        <div className="grid grid-cols-3 gap-3 text-center">
          <div className="border border-slate-200 rounded-lg bg-slate-50 px-3 py-2">
            <div className="text-[11px] text-slate-500">Equation</div>
            <div className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
              y = {slope.toFixed(1)}x {intercept >= 0 ? "+" : "-"} {Math.abs(intercept).toFixed(1)}
            </div>
          </div>
          <div className="border border-slate-200 rounded-lg bg-slate-50 px-3 py-2">
            <div className="text-[11px] text-slate-500">Slope Direction</div>
            <div className="text-sm font-semibold text-slate-900">
              {slope > 0 ? "Rising" : slope < 0 ? "Falling" : "Horizontal"}
            </div>
          </div>
          <div className="border border-slate-200 rounded-lg bg-slate-50 px-3 py-2">
            <div className="text-[11px] text-slate-500">X-Intercept</div>
            <div className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
              {xIntercept}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Unit Circle mode
  const rPx = 122;
  const rad = (angleDeg * Math.PI) / 180;
  const cosVal = Number(evaluate("cos(rad)", { rad }));
  const sinVal = Number(evaluate("sin(rad)", { rad }));
  const px = cx + cosVal * rPx;
  const py = cy - sinVal * rPx;

  const quadrant =
    angleDeg % 360 === 0 || angleDeg % 90 === 0
      ? "Axis"
      : angleDeg < 90
        ? "Quadrant I (+, +)"
        : angleDeg < 180
          ? "Quadrant II (-, +)"
          : angleDeg < 270
            ? "Quadrant III (-, -)"
            : "Quadrant IV (+, -)";

  return (
    <div className="space-y-3">
      <div className="border border-slate-200 rounded-xl bg-white p-3 overflow-hidden">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto max-h-[310px]"
          role="img"
          aria-label={`Unit circle at angle ${angleDeg} degrees`}
        >
          {/* Axes */}
          <line x1={80} y1={cy} x2={width - 80} y2={cy} stroke="#cbd5e1" strokeWidth={1.5} />
          <line x1={cx} y1={24} x2={cx} y2={height - 24} stroke="#cbd5e1" strokeWidth={1.5} />

          {/* Unit Circle */}
          <circle cx={cx} cy={cy} r={rPx} fill="none" stroke="#334155" strokeWidth={2} />

          {/* cos(theta) horizontal leg */}
          <line x1={cx} y1={cy} x2={px} y2={cy} stroke="#0284c7" strokeWidth={3.5} />
          {/* sin(theta) vertical leg */}
          <line x1={px} y1={cy} x2={px} y2={py} stroke="#059669" strokeWidth={3.5} />

          {/* Radius Hypotenuse (r = 1) */}
          <line x1={cx} y1={cy} x2={px} y2={py} stroke="#0f172a" strokeWidth={2.4} />

          {/* Point on circle */}
          <circle cx={px} cy={py} r={6} fill="#d97706" stroke="#ffffff" strokeWidth={2} />

          {/* Labels */}
          <text
            x={(cx + px) / 2}
            y={cy + (sinVal >= 0 ? 18 : -10)}
            textAnchor="middle"
            fontSize="12"
            fontWeight="600"
            fill="#0284c7"
          >
            cos = {cosVal.toFixed(2)}
          </text>
          <text
            x={px + (cosVal >= 0 ? 10 : -10)}
            y={(cy + py) / 2}
            textAnchor={cosVal >= 0 ? "start" : "end"}
            fontSize="12"
            fontWeight="600"
            fill="#059669"
          >
            sin = {sinVal.toFixed(2)}
          </text>
        </svg>
      </div>

      <div className="grid grid-cols-3 gap-3 text-center">
        <div className="border border-sky-200 rounded-lg bg-sky-50 px-3 py-2">
          <div className="text-[11px] text-sky-700">cos(θ) (X)</div>
          <div className="font-mono text-sm font-semibold text-sky-950 tabular-nums">
            {cosVal.toFixed(3)}
          </div>
        </div>
        <div className="border border-emerald-200 rounded-lg bg-emerald-50 px-3 py-2">
          <div className="text-[11px] text-emerald-700">sin(θ) (Y)</div>
          <div className="font-mono text-sm font-semibold text-emerald-950 tabular-nums">
            {sinVal.toFixed(3)}
          </div>
        </div>
        <div className="border border-slate-200 rounded-lg bg-slate-50 px-3 py-2">
          <div className="text-[11px] text-slate-500">Region</div>
          <div className="text-xs font-semibold text-slate-900 pt-0.5">{quadrant}</div>
        </div>
      </div>
    </div>
  );
}
