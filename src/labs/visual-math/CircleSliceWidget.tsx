import { evaluate } from "mathjs";

interface CircleSliceWidgetProps {
  slices: number;
  radius: number;
}

function polarToCartesian(cx: number, cy: number, r: number, angleRad: number) {
  return {
    x: cx + r * Math.cos(angleRad),
    y: cy + r * Math.sin(angleRad),
  };
}

function describeWedgePath(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number,
): string {
  const p1 = polarToCartesian(cx, cy, r, startAngle);
  const p2 = polarToCartesian(cx, cy, r, endAngle);
  const largeArc = endAngle - startAngle > Math.PI ? 1 : 0;
  return `M ${cx} ${cy} L ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)} Z`;
}

export function CircleSliceWidget({ slices, radius }: CircleSliceWidgetProps) {
  const n = Math.max(4, Math.min(64, slices));
  const dTheta = (2 * Math.PI) / n;

  // Circle on left side of 820x320 stage
  const circleCx = 145;
  const circleCy = 160;
  const pxRadius = 56 + radius * 14; // visually scales with radius 1..5

  // Unrolled interlocking rectangle on right side
  const rectStartX = 355;
  const rectMidY = 160;
  const chordW = 2 * pxRadius * Math.sin(dTheta / 2);
  const halfStep = chordW / 2;
  const wedgeHeight = pxRadius * Math.cos(dTheta / 2);

  // Scale rectangle horizontally if needed to fit inside SVG
  const totalApproxWidth = (n / 2) * chordW + halfStep;
  const maxWidth = 365;
  const xScale = totalApproxWidth > maxWidth ? maxWidth / totalApproxWidth : 1;

  const exactArea = Number(evaluate("pi * r * r", { r: radius })).toFixed(2);
  const halfCirc = Number(evaluate("pi * r", { r: radius })).toFixed(2);
  const approxRectWidth = (
    (n / 2) *
    2 *
    radius *
    Math.sin(Math.PI / n)
  ).toFixed(2);

  return (
    <div className="space-y-3">
      <div className="border border-slate-200 rounded-xl bg-white p-3 overflow-hidden">
        <svg
          viewBox="0 0 820 320"
          className="w-full h-auto max-h-[300px]"
          role="img"
          aria-label={`Circle sliced into ${n} wedges and unrolled into an approximate rectangle`}
        >
          {/* Left: Sliced Circle */}
          <text x={circleCx} y={24} textAnchor="middle" fontSize="13" fontWeight="600" fill="#334155">
            Circle ({n} wedges)
          </text>
          {Array.from({ length: n }).map((_, idx) => {
            const start = -Math.PI / 2 + idx * dTheta;
            const end = start + dTheta;
            const isEven = idx % 2 === 0;
            return (
              <path
                key={`c-${idx}`}
                d={describeWedgePath(circleCx, circleCy, pxRadius, start, end)}
                fill={isEven ? "#0284c7" : "#059669"}
                fillOpacity={0.82}
                stroke="#ffffff"
                strokeWidth={n > 36 ? 0.6 : 1.2}
              />
            );
          })}
          {/* Radius marker */}
          <line
            x1={circleCx}
            y1={circleCy}
            x2={circleCx + pxRadius}
            y2={circleCy}
            stroke="#0f172a"
            strokeWidth={2}
            strokeDasharray="4 3"
          />
          <text
            x={circleCx + pxRadius / 2}
            y={circleCy - 7}
            textAnchor="middle"
            fontSize="12"
            fontWeight="600"
            fill="#0f172a"
          >
            r = {radius}
          </text>

          {/* Arrow connecting circle to unrolled rectangle */}
          <line x1={282} y1={160} x2={326} y2={160} stroke="#64748b" strokeWidth={2} />
          <polygon points="326,155 336,160 326,165" fill="#64748b" />

          {/* Right: Unrolled Alternating Wedges */}
          <text x={540} y={24} textAnchor="middle" fontSize="13" fontWeight="600" fill="#334155">
            Unrolled Interlocking Shape
          </text>
          {Array.from({ length: n }).map((_, idx) => {
            const isEven = idx % 2 === 0;
            const slotX = rectStartX + idx * halfStep * xScale;
            const halfW = halfStep * xScale;
            const topY = rectMidY - wedgeHeight / 2;
            const botY = rectMidY + wedgeHeight / 2;

            // Even wedges point UP (tip at top, arc base at bottom)
            // Odd wedges point DOWN (tip at bottom, arc base at top)
            const points = isEven
              ? `${slotX + halfW},${topY} ${slotX},${botY} ${slotX + 2 * halfW},${botY}`
              : `${slotX},${topY} ${slotX + 2 * halfW},${topY} ${slotX + halfW},${botY}`;

            return (
              <polygon
                key={`u-${idx}`}
                points={points}
                fill={isEven ? "#0284c7" : "#059669"}
                fillOpacity={0.82}
                stroke="#ffffff"
                strokeWidth={n > 36 ? 0.5 : 1}
              />
            );
          })}

          {/* Width & Height bracket annotations */}
          <line
            x1={rectStartX}
            y1={rectMidY + wedgeHeight / 2 + 18}
            x2={rectStartX + totalApproxWidth * xScale}
            y2={rectMidY + wedgeHeight / 2 + 18}
            stroke="#0f172a"
            strokeWidth={1.6}
          />
          <text
            x={rectStartX + (totalApproxWidth * xScale) / 2}
            y={rectMidY + wedgeHeight / 2 + 36}
            textAnchor="middle"
            fontSize="12"
            fontWeight="600"
            fill="#0f172a"
          >
            Base ≈ πr = {halfCirc} (chord sum: {approxRectWidth})
          </text>

          <text
            x={rectStartX + totalApproxWidth * xScale + 12}
            y={rectMidY + 4}
            textAnchor="start"
            fontSize="12"
            fontWeight="600"
            fill="#0f172a"
          >
            h ≈ r ({radius})
          </text>
        </svg>
      </div>

      <div className="grid grid-cols-3 gap-3 text-center">
        <div className="border border-slate-200 rounded-lg bg-slate-50 px-3 py-2">
          <div className="text-[11px] text-slate-500">Half Circumference (πr)</div>
          <div className="font-mono text-sm font-semibold text-slate-900 tabular-nums">{halfCirc}</div>
        </div>
        <div className="border border-slate-200 rounded-lg bg-slate-50 px-3 py-2">
          <div className="text-[11px] text-slate-500">Rectangle Height (r)</div>
          <div className="font-mono text-sm font-semibold text-slate-900 tabular-nums">{radius}</div>
        </div>
        <div className="border border-sky-200 rounded-lg bg-sky-50 px-3 py-2">
          <div className="text-[11px] text-sky-700">Circle Area (πr²)</div>
          <div className="font-mono text-sm font-semibold text-sky-950 tabular-nums">{exactArea}</div>
        </div>
      </div>
    </div>
  );
}
