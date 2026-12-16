import { useCallback, useEffect, useImperativeHandle, useMemo, useState, type Ref } from "react";
import { RotateCcw } from "lucide-react";
import type { Topic } from "../../curriculum/schema.ts";
import { NumericSlider, ToggleGroup } from "../../components/LabControls.tsx";
import type { LabController, LabStateSnapshot } from "../registry.ts";
import {
  CHEMISTRY_RANGES,
  computeChemistryDerived,
  computeDilution,
  computePh,
  computeTitration,
  createInitialChemistryState,
  describeChemistryState,
  evaluateChemistryCondition,
  type ChemistryLabState,
  type ChemistryMode,
  type SolutionKind,
} from "./chemistry-logic.ts";

interface Props {
  topic: Topic;
  ref?: Ref<LabController>;
  onStateChange?: (snapshot: LabStateSnapshot) => void;
  predictionUnlocked?: boolean;
}

const MODE_OPTIONS: ReadonlyArray<{ value: ChemistryMode; label: string }> = [
  { value: "dilution", label: "Dilution" },
  { value: "ph", label: "pH Bench" },
  { value: "titration", label: "Titration" },
];

const KIND_OPTIONS: ReadonlyArray<{ value: SolutionKind; label: string }> = [
  { value: "strong-acid", label: "Strong acid" },
  { value: "strong-base", label: "Strong base" },
];

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function finiteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function pickNumber(primary: unknown, fallback: unknown): number | null {
  return finiteNumber(primary) ?? finiteNumber(fallback);
}

const R = CHEMISTRY_RANGES;

export function ChemistryBenchLab({
  topic,
  ref,
  onStateChange,
  predictionUnlocked = true,
}: Props) {
  const cfg = topic.initialLabConfig ?? {};
  const [state, setState] = useState<ChemistryLabState>(() => createInitialChemistryState(cfg));
  const [lastAction, setLastAction] = useState("loaded_topic");

  useEffect(() => {
    setState(createInitialChemistryState(topic.initialLabConfig ?? {}));
    setLastAction("loaded_topic");
  }, [topic.id, topic.initialLabConfig]);

  const buildSnapshot = useCallback((): LabStateSnapshot => {
    const derived = computeChemistryDerived(state);
    return {
      labId: "chemistry-bench",
      summaryText: describeChemistryState(state),
      structuredState: { ...state, ...derived, derived },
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
        if (!predictionUnlocked) return;
        setLastAction(`labCommand:${action}`);
        setState((prev) => {
          if (action === "restore_snapshot") {
            const snap =
              payload.snapshot && typeof payload.snapshot === "object"
                ? (payload.snapshot as { structuredState?: Record<string, unknown> })
                : null;
            const restored = (snap?.structuredState ?? payload) as Record<string, unknown>;
            return createInitialChemistryState({ ...prev, ...restored });
          }
          const nextWithStep = (patch: Partial<ChemistryLabState>): ChemistryLabState =>
            createInitialChemistryState({
              ...prev,
              ...patch,
              stepCount: prev.stepCount + 1,
            });
          if (
            action === "set_mode" &&
            (payload.mode === "dilution" || payload.mode === "ph" || payload.mode === "titration")
          ) {
            return nextWithStep({ mode: payload.mode });
          }
          if (action === "set_solution_kind") {
            const kind = payload.kind ?? payload.solutionKind;
            if (kind === "strong-acid" || kind === "strong-base") {
              return nextWithStep({ solutionKind: kind });
            }
            return prev;
          }
          if (action === "set_stock_molarity") {
            const value = pickNumber(payload.stockMolarity, payload.molarity);
            if (value === null) return prev;
            return nextWithStep({
              stockMolarity: clamp(value, R.stockMolarity.min, R.stockMolarity.max),
            });
          }
          if (action === "set_stock_volume") {
            const value = pickNumber(payload.stockVolumeMl, payload.volumeMl);
            if (value === null) return prev;
            const stockVolumeMl = clamp(value, R.stockVolumeMl.min, R.stockVolumeMl.max);
            return nextWithStep({
              stockVolumeMl,
              finalVolumeMl: Math.max(prev.finalVolumeMl, stockVolumeMl),
            });
          }
          if (action === "set_final_volume") {
            const value = pickNumber(payload.finalVolumeMl, payload.volumeMl);
            if (value === null) return prev;
            return nextWithStep({
              finalVolumeMl: clamp(value, prev.stockVolumeMl, R.finalVolumeMl.max),
            });
          }
          if (action === "set_ph_molarity") {
            const value = pickNumber(payload.phMolarity, payload.molarity);
            if (value === null) return prev;
            return nextWithStep({
              phMolarity: clamp(value, R.phMolarity.min, R.phMolarity.max),
            });
          }
          if (action === "set_analyte_molarity") {
            const value = pickNumber(payload.analyteMolarity, payload.molarity);
            if (value === null) return prev;
            return nextWithStep({
              analyteMolarity: clamp(value, R.analyteMolarity.min, R.analyteMolarity.max),
            });
          }
          if (action === "set_analyte_volume") {
            const value = pickNumber(payload.analyteVolumeMl, payload.volumeMl);
            if (value === null) return prev;
            return nextWithStep({
              analyteVolumeMl: clamp(value, R.analyteVolumeMl.min, R.analyteVolumeMl.max),
            });
          }
          if (action === "set_titrant_molarity") {
            const value = pickNumber(payload.titrantMolarity, payload.molarity);
            if (value === null) return prev;
            return nextWithStep({
              titrantMolarity: clamp(value, R.titrantMolarity.min, R.titrantMolarity.max),
            });
          }
          if (action === "set_titrant_volume") {
            const value = pickNumber(payload.titrantVolumeMl, payload.volumeMl);
            if (value === null) return prev;
            return nextWithStep({
              titrantVolumeMl: clamp(value, R.titrantVolumeMl.min, R.titrantVolumeMl.max),
            });
          }
          return prev;
        });
      },
      getSnapshot: buildSnapshot,
      checkCondition(expectedCondition: string) {
        return evaluateChemistryCondition(state, expectedCondition);
      },
    }),
    [buildSnapshot, predictionUnlocked, state],
  );

  const dilution = computeDilution(state);
  const phResult = computePh(state);
  const titration = computeTitration(state);
  const activePh = state.mode === "ph" ? phResult.ph : state.mode === "titration" ? titration.ph : 0;
  const phCategory =
    state.mode === "ph" || state.mode === "titration"
      ? activePh < 6.995
        ? "Acidic"
        : activePh > 7.005
          ? "Basic"
          : "Neutral"
      : null;

  const titrationCurve = useMemo(() => {
    const points: string[] = [];
    for (let v = 0; v <= 100; v += 1) {
      const result = computeTitration({ ...state, titrantVolumeMl: v });
      const x = 52 + (v / 100) * 348;
      const y = 208 - (result.ph / 14) * 172;
      points.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    }
    const markerX = 52 + (clamp(state.titrantVolumeMl, 0, 100) / 100) * 348;
    const markerY = 208 - (clamp(titration.ph, 0, 14) / 14) * 172;
    const eqX = 52 + (clamp(titration.equivalencePointVolumeMl, 0, 100) / 100) * 348;
    return {
      path: `M${points.join(" L")}`,
      markerX,
      markerY,
      eqX,
      eqInRange: titration.equivalencePointVolumeMl >= 0 && titration.equivalencePointVolumeMl <= 100,
    };
  }, [state, titration.equivalencePointVolumeMl, titration.ph]);

  const particleCount = clamp(Math.round(dilution.soluteMmol / 5), 1, 20);
  const stockLiquidHeight = 34 + (clamp(state.stockVolumeMl, 5, 100) / 100) * 96;
  const finalLiquidHeight = 34 + (clamp(state.finalVolumeMl, 5, 1000) / 1000) * 96;
  const phMarkerX = 32 + (clamp(activePh, 0, 14) / 14) * 356;

  const updateState = (patch: Partial<ChemistryLabState>, action: string) => {
    if (!predictionUnlocked) return;
    setState((prev) =>
      createInitialChemistryState({
        ...prev,
        ...patch,
        stepCount: prev.stepCount + 1,
      }),
    );
    setLastAction(action);
  };

  const tabClass = (active: boolean) =>
    `min-h-9 px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 ${
      active ? "bg-white text-slate-900 shadow-xs ring-1 ring-slate-200" : "text-slate-600 hover:text-slate-900"
    }`;

  return (
    <div className="flex flex-col gap-4 w-full">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label="Chemistry bench mode" className="inline-flex flex-wrap gap-1 p-1 bg-slate-100 rounded-lg">
          {MODE_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={state.mode === option.value}
              disabled={!predictionUnlocked}
              onClick={() => updateState({ mode: option.value }, `switch_mode:${option.value}`)}
              className={tabClass(state.mode === option.value)}
            >
              {option.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          disabled={!predictionUnlocked}
          onClick={() => {
            setState(createInitialChemistryState(cfg));
            setLastAction("reset");
          }}
          className="inline-flex items-center gap-1.5 min-h-9 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-60"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          Reset bench
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-3">
          <figure className="border border-slate-200 rounded-xl bg-white p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <figcaption className="text-xs font-semibold text-slate-800">
                {state.mode === "dilution"
                  ? "Particle view: conserved solute"
                  : state.mode === "ph"
                    ? "pH scale and dominant ions"
                    : "Titration curve (strong acid + strong base)"}
              </figcaption>
              <span className="text-[11px] font-mono text-slate-500">ideal, 25 °C</span>
            </div>

            {state.mode === "dilution" ? (
              <svg
                viewBox="0 0 420 210"
                role="img"
                aria-labelledby="chem-dilution-title chem-dilution-desc"
                className="w-full h-auto"
              >
                <title id="chem-dilution-title">Dilution beaker diagram</title>
                <desc id="chem-dilution-desc">
                  Stock beaker {state.stockMolarity.toFixed(2)} molar {state.stockVolumeMl.toFixed(1)} milliliters
                  becomes final beaker {dilution.molarity.toFixed(3)} molar {state.finalVolumeMl.toFixed(1)} milliliters
                  with the same {dilution.soluteMmol.toFixed(1)} millimoles of solute.
                </desc>
                {[
                  { x: 46, label: "Stock", sub: `${state.stockMolarity.toFixed(2)} M · ${state.stockVolumeMl.toFixed(0)} mL`, height: stockLiquidHeight, fill: "#bae6fd" },
                  { x: 252, label: "After dilution", sub: `${dilution.molarity.toFixed(3)} M · ${state.finalVolumeMl.toFixed(0)} mL`, height: finalLiquidHeight, fill: "#e0f2fe" },
                ].map((beaker, beakerIndex) => (
                  <g key={beaker.label}>
                    <rect x={beaker.x} y={38} width={118} height={140} rx={8} fill="#f8fafc" stroke="#475569" strokeWidth={2} />
                    <rect
                      x={beaker.x + 4}
                      y={174 - beaker.height}
                      width={110}
                      height={beaker.height}
                      rx={5}
                      fill={beaker.fill}
                      stroke="#0284c7"
                      strokeWidth={1.5}
                    />
                    {Array.from({ length: particleCount }, (_, i) => {
                      const row = i % 4;
                      const col = Math.floor(i / 4) % 5;
                      const px = beaker.x + 16 + col * 19 + (row % 2) * 4;
                      const py = 168 - row * Math.min(22, Math.max(10, beaker.height / 6)) - beakerIndex * 2;
                      return (
                        <circle key={i} cx={px} cy={Math.max(52, py)} r={4} fill="#0369a1" stroke="#ffffff" strokeWidth={1} />
                      );
                    })}
                    <text x={beaker.x + 59} y={26} textAnchor="middle" className="fill-slate-900 text-[12px] font-semibold">
                      {beaker.label}
                    </text>
                    <text x={beaker.x + 59} y={194} textAnchor="middle" className="fill-slate-600 text-[11px] font-mono">
                      {beaker.sub}
                    </text>
                  </g>
                ))}
                <path d="M186 108 L230 108" stroke="#475569" strokeWidth={2} />
                <path d="M222 101 L232 108 L222 115" fill="none" stroke="#475569" strokeWidth={2} />
                <text x={208} y={98} textAnchor="middle" className="fill-slate-700 text-[11px] font-semibold">
                  + solvent
                </text>
                <text x={208} y={130} textAnchor="middle" className="fill-slate-600 text-[10px] font-mono">
                  {particleCount} drawn dots
                </text>
              </svg>
            ) : null}

            {state.mode === "ph" ? (
              <svg
                viewBox="0 0 420 210"
                role="img"
                aria-labelledby="chem-ph-title chem-ph-desc"
                className="w-full h-auto"
              >
                <title id="chem-ph-title">pH scale diagram</title>
                <desc id="chem-ph-desc">
                  A scale from pH 0 to 14 with a marker at pH {activePh.toFixed(2)} for the current{" "}
                  {state.solutionKind === "strong-acid" ? "strong acid" : "strong base"} solution.
                </desc>
                <defs>
                  <linearGradient id="chem-ph-gradient" x1="0" x2="1" y1="0" y2="0">
                    <stop offset="0%" stopColor="#fecaca" />
                    <stop offset="50%" stopColor="#dcfce7" />
                    <stop offset="100%" stopColor="#bfdbfe" />
                  </linearGradient>
                </defs>
                <text x={32} y={28} className="fill-slate-700 text-[11px] font-semibold">
                  Acidic (pH &lt; 7)
                </text>
                <text x={188} y={28} className="fill-slate-700 text-[11px] font-semibold">
                  Neutral 7
                </text>
                <text x={330} y={28} className="fill-slate-700 text-[11px] font-semibold">
                  Basic (pH &gt; 7)
                </text>
                <rect x={32} y={52} width={356} height={26} rx={13} fill="url(#chem-ph-gradient)" stroke="#64748b" strokeWidth={1.5} />
                {[0, 2, 4, 6, 7, 8, 10, 12, 14].map((tick) => {
                  const x = 32 + (tick / 14) * 356;
                  return (
                    <g key={tick}>
                      <line x1={x} y1={72} x2={x} y2={84} stroke="#475569" strokeWidth={1} />
                      <text x={x} y={98} textAnchor="middle" className="fill-slate-600 text-[10px] font-mono">
                        {tick}
                      </text>
                    </g>
                  );
                })}
                <line x1={phMarkerX} y1={48} x2={phMarkerX} y2={112} stroke="#1e293b" strokeWidth={2} strokeDasharray="4 3" />
                <polygon
                  points={`${phMarkerX},44 ${phMarkerX - 7},32 ${phMarkerX + 7},32`}
                  fill="#1e293b"
                />
                <text x={phMarkerX} y={20} textAnchor="middle" className="fill-slate-900 text-[12px] font-bold">
                  {activePh.toFixed(2)}
                </text>
                <g>
                  <rect x={52} y={132} width={138} height={58} rx={10} fill="#f8fafc" stroke="#475569" strokeWidth={1.5} />
                  <text x={121} y={151} textAnchor="middle" className="fill-slate-700 text-[11px] font-semibold">
                    {state.solutionKind === "strong-acid" ? "H₃O⁺ ions" : "OH⁻ ions"}
                  </text>
                  <text x={121} y={170} textAnchor="middle" className="fill-slate-900 text-[13px] font-mono">
                    {phResult.molarity.toFixed(3)} M
                  </text>
                  <text x={121} y={184} textAnchor="middle" className="fill-slate-500 text-[10px]">
                    complete dissociation
                  </text>
                </g>
                <text x={230} y={150} className="fill-slate-700 text-[11px]">
                  pH = {state.solutionKind === "strong-acid" ? "−log₁₀([H⁺])" : "14 + log₁₀([OH⁻])"}
                </text>
                <text x={230} y={170} className="fill-slate-600 text-[11px] font-mono">
                  pH = {activePh.toFixed(2)}
                </text>
                <text x={230} y={188} className="fill-slate-500 text-[10px]">
                  Strong {state.solutionKind === "strong-acid" ? "acid" : "base"} model
                </text>
              </svg>
            ) : null}

            {state.mode === "titration" ? (
              <svg
                viewBox="0 0 420 230"
                role="img"
                aria-labelledby="chem-titration-title chem-titration-desc"
                className="w-full h-auto"
              >
                <title id="chem-titration-title">Titration curve</title>
                <desc id="chem-titration-desc">
                  pH versus added base volume from 0 to 100 milliliters. Current volume{" "}
                  {state.titrantVolumeMl.toFixed(2)} milliliters gives pH {titration.ph.toFixed(2)}.
                  Equivalence volume is {titration.equivalencePointVolumeMl.toFixed(2)} milliliters.
                </desc>
                {[0, 7, 14].map((tick) => {
                  const y = 208 - (tick / 14) * 172;
                  return (
                    <g key={tick}>
                      <line x1={52} y1={y} x2={400} y2={y} stroke="#e2e8f0" strokeWidth={1} />
                      <text x={42} y={y + 4} textAnchor="end" className="fill-slate-500 text-[10px] font-mono">
                        {tick}
                      </text>
                    </g>
                  );
                })}
                {[0, 25, 50, 75, 100].map((tick) => {
                  const x = 52 + (tick / 100) * 348;
                  return (
                    <g key={tick}>
                      <line x1={x} y1={36} x2={x} y2={208} stroke="#f1f5f9" strokeWidth={1} />
                      <text x={x} y={222} textAnchor="middle" className="fill-slate-500 text-[10px] font-mono">
                        {tick}
                      </text>
                    </g>
                  );
                })}
                <line x1={52} y1={36} x2={52} y2={208} stroke="#475569" strokeWidth={1.5} />
                <line x1={52} y1={208} x2={400} y2={208} stroke="#475569" strokeWidth={1.5} />
                <text x={225} y={16} textAnchor="middle" className="fill-slate-600 text-[11px] font-semibold">
                  Added base volume (mL)
                </text>
                <text x={14} y={126} textAnchor="middle" transform="rotate(-90 14 126)" className="fill-slate-600 text-[11px] font-semibold">
                  pH
                </text>
                {titrationCurve.eqInRange ? (
                  <g>
                    <line
                      x1={titrationCurve.eqX}
                      y1={36}
                      x2={titrationCurve.eqX}
                      y2={208}
                      stroke="#64748b"
                      strokeWidth={1.5}
                      strokeDasharray="5 4"
                    />
                    <text x={titrationCurve.eqX + 5} y={48} className="fill-slate-600 text-[10px] font-mono">
                      Veq {titration.equivalencePointVolumeMl.toFixed(1)} mL
                    </text>
                  </g>
                ) : null}
                <path d={titrationCurve.path} fill="none" stroke="#7c3aed" strokeWidth={2.5} />
                <circle
                  cx={titrationCurve.markerX}
                  cy={titrationCurve.markerY}
                  r={5.5}
                  fill="#ffffff"
                  stroke="#1e293b"
                  strokeWidth={2.5}
                />
                <text
                  x={clamp(titrationCurve.markerX + 8, 56, 330)}
                  y={clamp(titrationCurve.markerY - 10, 42, 198)}
                  className="fill-slate-900 text-[11px] font-bold font-mono"
                >
                  pH {titration.ph.toFixed(2)}
                </text>
              </svg>
            ) : null}
          </figure>

          <div
            role="status"
            aria-live="polite"
            className="border border-emerald-200 rounded-xl bg-emerald-50/60 p-3 text-xs text-emerald-950 leading-relaxed"
          >
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="font-semibold text-emerald-900">Current result</span>
              {phCategory ? (
                <span className="inline-block px-2 py-0.5 text-[11px] font-semibold rounded border border-emerald-300 bg-white text-emerald-950">
                  Solution status: {phCategory}
                </span>
              ) : null}
            </div>
            {describeChemistryState(state)}
          </div>

          <div className="border border-slate-200 rounded-xl bg-white p-3 overflow-x-auto">
            <table className="w-full text-xs text-left">
              <caption className="text-left text-[11px] font-semibold text-slate-700 mb-1.5">
                Current readings (text alternative to the diagram)
              </caption>
              <tbody className="divide-y divide-slate-100">
                {state.mode === "dilution" ? (
                  <>
                    <tr>
                      <th scope="row" className="py-1 pr-2 font-medium text-slate-600">Diluted concentration</th>
                      <td className="py-1 font-mono text-slate-900">{dilution.molarity.toFixed(4)} M</td>
                    </tr>
                    <tr>
                      <th scope="row" className="py-1 pr-2 font-medium text-slate-600">Dilution factor</th>
                      <td className="py-1 font-mono text-slate-900">{dilution.dilutionFactor.toFixed(2)}×</td>
                    </tr>
                    <tr>
                      <th scope="row" className="py-1 pr-2 font-medium text-slate-600">Solute amount</th>
                      <td className="py-1 font-mono text-slate-900">{dilution.soluteMmol.toFixed(2)} mmol</td>
                    </tr>
                  </>
                ) : null}
                {state.mode === "ph" ? (
                  <>
                    <tr>
                      <th scope="row" className="py-1 pr-2 font-medium text-slate-600">Solution</th>
                      <td className="py-1 text-slate-900">
                        {state.solutionKind === "strong-acid" ? "Strong acid" : "Strong base"}
                      </td>
                    </tr>
                    <tr>
                      <th scope="row" className="py-1 pr-2 font-medium text-slate-600">Concentration</th>
                      <td className="py-1 font-mono text-slate-900">{phResult.molarity.toFixed(4)} M</td>
                    </tr>
                    <tr>
                      <th scope="row" className="py-1 pr-2 font-medium text-slate-600">pH</th>
                      <td className="py-1 font-mono text-slate-900">{phResult.ph.toFixed(3)}</td>
                    </tr>
                    <tr>
                      <th scope="row" className="py-1 pr-2 font-medium text-slate-600">Dominant ion</th>
                      <td className="py-1 text-slate-900">
                        {state.solutionKind === "strong-acid" ? "H₃O⁺ (acidic)" : "OH⁻ (basic)"}
                      </td>
                    </tr>
                  </>
                ) : null}
                {state.mode === "titration" ? (
                  <>
                    <tr>
                      <th scope="row" className="py-1 pr-2 font-medium text-slate-600">Current pH</th>
                      <td className="py-1 font-mono text-slate-900">{titration.ph.toFixed(3)}</td>
                    </tr>
                    <tr>
                      <th scope="row" className="py-1 pr-2 font-medium text-slate-600">Equivalence volume</th>
                      <td className="py-1 font-mono text-slate-900">
                        {titration.equivalencePointVolumeMl.toFixed(2)} mL
                      </td>
                    </tr>
                    <tr>
                      <th scope="row" className="py-1 pr-2 font-medium text-slate-600">Added base</th>
                      <td className="py-1 font-mono text-slate-900">{state.titrantVolumeMl.toFixed(2)} mL</td>
                    </tr>
                    <tr>
                      <th scope="row" className="py-1 pr-2 font-medium text-slate-600">Equivalence reached</th>
                      <td className="py-1 text-slate-900">
                        {titration.equivalenceReached ? "Yes (neutral, pH 7.00)" : "No"}
                      </td>
                    </tr>
                    <tr>
                      <th scope="row" className="py-1 pr-2 font-medium text-slate-600">Excess</th>
                      <td className="py-1 font-mono text-slate-900">
                        {titration.excessAcidMmol > 1e-12
                          ? `${titration.excessAcidMmol.toFixed(4)} mmol acid`
                          : titration.excessBaseMmol > 1e-12
                            ? `${titration.excessBaseMmol.toFixed(4)} mmol base`
                            : "0.0000 mmol (exact equivalence)"}
                      </td>
                    </tr>
                  </>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>

        <div className="space-y-4">
          <div className="border border-slate-200 rounded-xl bg-white p-4 space-y-4">
            {state.mode === "dilution" ? (
              <>
                <p className="text-xs text-slate-600">
                  Moles of solute stay constant: <span className="font-mono">C₁V₁ = C₂V₂</span>.
                  Add solvent to see the concentration fall and the particles spread out. Final
                  volume stays at least the stock volume (V₂ ≥ V₁).
                </p>
                <NumericSlider
                  label="Stock concentration (C₁)"
                  value={state.stockMolarity}
                  min={R.stockMolarity.min}
                  max={R.stockMolarity.max}
                  step={R.stockMolarity.step}
                  unit="M"
                  decimals={2}
                  accentClass="accent-cyan-600"
                  disabled={!predictionUnlocked}
                  onChange={(value) => updateState({ stockMolarity: value }, "set_stock_molarity")}
                />
                <NumericSlider
                  label="Stock volume (V₁)"
                  value={state.stockVolumeMl}
                  min={R.stockVolumeMl.min}
                  max={R.stockVolumeMl.max}
                  step={R.stockVolumeMl.step}
                  unit="mL"
                  decimals={1}
                  accentClass="accent-cyan-600"
                  disabled={!predictionUnlocked}
                  onChange={(value) => updateState({ stockVolumeMl: value }, "set_stock_volume")}
                />
                <NumericSlider
                  label="Final volume (V₂)"
                  value={state.finalVolumeMl}
                  min={state.stockVolumeMl}
                  max={R.finalVolumeMl.max}
                  step={R.finalVolumeMl.step}
                  unit="mL"
                  decimals={1}
                  accentClass="accent-cyan-600"
                  disabled={!predictionUnlocked}
                  hint="Final volume must be at least V₁ and can go up to 1000 mL to explore large dilution factors."
                  onChange={(value) => updateState({ finalVolumeMl: value }, "set_final_volume")}
                />
              </>
            ) : null}

            {state.mode === "ph" ? (
              <>
                <p className="text-xs text-slate-600">
                  Strong electrolytes dissociate completely in water. For a strong acid{" "}
                  <span className="font-mono">pH = −log₁₀(C)</span>; for a strong base{" "}
                  <span className="font-mono">pH = 14 + log₁₀(C)</span>.
                </p>
                <ToggleGroup
                  label="Solution kind"
                  value={state.solutionKind}
                  options={KIND_OPTIONS}
                  disabled={!predictionUnlocked}
                  onChange={(value) => updateState({ solutionKind: value }, "set_solution_kind")}
                />
                <NumericSlider
                  label="Solution concentration"
                  value={state.phMolarity}
                  min={R.phMolarity.min}
                  max={R.phMolarity.max}
                  step={R.phMolarity.step}
                  unit="M"
                  decimals={3}
                  accentClass="accent-cyan-600"
                  disabled={!predictionUnlocked}
                  hint="Model range 0.001 M to 1.000 M (ideal 25 °C)."
                  onChange={(value) => updateState({ phMolarity: value }, "set_ph_molarity")}
                />
                <div className="flex flex-wrap gap-2">
                  {[0.1, 0.01, 0.001].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      disabled={!predictionUnlocked}
                      onClick={() => updateState({ phMolarity: preset }, `preset_ph:${preset}`)}
                      className="min-h-9 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-60"
                    >
                      {preset === 0.1 ? "0.100 M" : preset === 0.01 ? "0.010 M" : "0.001 M"}
                    </button>
                  ))}
                </div>
              </>
            ) : null}

            {state.mode === "titration" ? (
              <>
                <p className="text-xs text-slate-600">
                  Strong acid analyte in the flask, strong base added from the burette. The curve is
                  steepest near <span className="font-mono">Veq = CₐVₐ / C_b</span>.
                </p>
                <NumericSlider
                  label="Analyte (acid) concentration"
                  value={state.analyteMolarity}
                  min={R.analyteMolarity.min}
                  max={R.analyteMolarity.max}
                  step={R.analyteMolarity.step}
                  unit="M"
                  decimals={3}
                  accentClass="accent-violet-600"
                  disabled={!predictionUnlocked}
                  onChange={(value) => updateState({ analyteMolarity: value }, "set_analyte_molarity")}
                />
                <NumericSlider
                  label="Analyte volume"
                  value={state.analyteVolumeMl}
                  min={R.analyteVolumeMl.min}
                  max={R.analyteVolumeMl.max}
                  step={R.analyteVolumeMl.step}
                  unit="mL"
                  decimals={1}
                  accentClass="accent-violet-600"
                  disabled={!predictionUnlocked}
                  onChange={(value) => updateState({ analyteVolumeMl: value }, "set_analyte_volume")}
                />
                <NumericSlider
                  label="Titrant (base) concentration"
                  value={state.titrantMolarity}
                  min={R.titrantMolarity.min}
                  max={R.titrantMolarity.max}
                  step={R.titrantMolarity.step}
                  unit="M"
                  decimals={3}
                  accentClass="accent-violet-600"
                  disabled={!predictionUnlocked}
                  onChange={(value) => updateState({ titrantMolarity: value }, "set_titrant_molarity")}
                />
                <NumericSlider
                  label="Added base volume"
                  value={state.titrantVolumeMl}
                  min={R.titrantVolumeMl.min}
                  max={R.titrantVolumeMl.max}
                  step={R.titrantVolumeMl.step}
                  numberStep={0.01}
                  unit="mL"
                  decimals={2}
                  accentClass="accent-violet-600"
                  disabled={!predictionUnlocked}
                  hint="Slider moves in 0.1 mL steps; numeric input/stepper reaches 0.01 mL precision (try 25.00 mL)."
                  onChange={(value) => updateState({ titrantVolumeMl: value }, "set_titrant_volume")}
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={!predictionUnlocked}
                    onClick={() => updateState({ titrantVolumeMl: 0 }, "preset_titrant:0")}
                    className="min-h-9 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-60"
                  >
                    Add 0 mL
                  </button>
                  <span
                    role="status"
                    aria-live="polite"
                    className="inline-block min-h-9 px-3 py-1.5 text-xs font-semibold rounded-lg border border-violet-200 bg-violet-50 text-violet-950 inline-flex items-center"
                  >
                    At equivalence: {titration.equivalenceReached ? "Yes (pH 7.00)" : "No"}
                  </span>
                </div>
              </>
            ) : null}
          </div>

          <p className="text-[11px] text-slate-500 leading-relaxed">
            Scope note: this bench models ideal aqueous strong monoprotic acids and bases at 25 °C
            with complete dissociation. It does not include weak-acid equilibria, buffers, activity
            coefficients, precipitation, or indicator colors.
          </p>
        </div>
      </div>
    </div>
  );
}
