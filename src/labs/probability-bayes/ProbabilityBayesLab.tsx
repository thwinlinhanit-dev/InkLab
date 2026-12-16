import { useCallback, useEffect, useImperativeHandle, useMemo, useState, type Ref } from "react";
import { RotateCcw } from "lucide-react";
import type { Topic } from "../../curriculum/schema.ts";
import { NumericSlider, ToggleGroup } from "../../components/LabControls.tsx";
import type { LabController, LabStateSnapshot } from "../registry.ts";
import {
  PROBABILITY_RANGES,
  SEED_MAX,
  computeBayes,
  createInitialProbabilityState,
  describeProbabilityState,
  evaluateProbabilityCondition,
  runSimulation,
  type ProbabilityLabState,
  type ProbabilityMode,
} from "./probability-logic.ts";

interface Props {
  topic: Topic;
  ref?: Ref<LabController>;
  onStateChange?: (snapshot: LabStateSnapshot) => void;
  predictionUnlocked?: boolean;
}

const MODE_OPTIONS: ReadonlyArray<{ value: ProbabilityMode; label: string }> = [
  { value: "bayes", label: "Bayes' theorem" },
  { value: "simulation", label: "Seeded simulation" },
];

const R = PROBABILITY_RANGES;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function finiteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function pickNumber(primary: unknown, fallback: unknown): number | null {
  return finiteNumber(primary) ?? finiteNumber(fallback);
}

function normalizeSamples(value: number): number {
  return clamp(Math.trunc(value), 0, 10000);
}

function normalizeSeed(value: number): number {
  return clamp(Math.trunc(value), 0, SEED_MAX);
}

function fmtPercent(value: number, digits = 1): string {
  return `${(value * 100).toFixed(digits)}%`;
}

function fmtCount(value: number): string {
  return value.toFixed(2);
}

export function ProbabilityBayesLab({
  topic,
  ref,
  onStateChange,
  predictionUnlocked = true,
}: Props) {
  const cfg = topic.initialLabConfig ?? {};
  const [state, setState] = useState<ProbabilityLabState>(() => createInitialProbabilityState(cfg));
  const [lastAction, setLastAction] = useState("loaded_topic");

  useEffect(() => {
    setState(createInitialProbabilityState(topic.initialLabConfig ?? {}));
    setLastAction("loaded_topic");
  }, [topic.id, topic.initialLabConfig]);

  const bayes = useMemo(
    () => computeBayes(state.prior, state.sensitivity, state.falsePositive),
    [state.prior, state.sensitivity, state.falsePositive],
  );

  const simulation = useMemo(
    () =>
      state.mode === "simulation"
        ? runSimulation({
            prior: state.prior,
            sensitivity: state.sensitivity,
            falsePositive: state.falsePositive,
            samples: state.samples,
            seed: state.seed,
          })
        : null,
    [state.mode, state.prior, state.sensitivity, state.falsePositive, state.samples, state.seed],
  );

  const buildSnapshot = useCallback((): LabStateSnapshot => {
    return {
      labId: "probability-bayes",
      summaryText: describeProbabilityState(state),
      structuredState: {
        ...state,
        posterior: bayes.posterior,
        positiveRate: bayes.positiveRate,
        jointTruePositive: bayes.jointTruePositive,
        jointFalsePositive: bayes.jointFalsePositive,
        jointTrueNegative: (1 - bayes.prior) * (1 - bayes.falsePositive),
        jointFalseNegative: bayes.prior * (1 - bayes.sensitivity),
        observedPositiveRate: simulation?.observedPositiveRate,
        observedPosterior: simulation?.observedPosterior,
        bayes,
        simulation: simulation ?? undefined,
      },
      lastUserAction: lastAction,
      error: null,
    };
  }, [bayes, lastAction, simulation, state]);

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
            return createInitialProbabilityState({ ...prev, ...restored });
          }
          if (
            action === "set_mode" &&
            (payload.mode === "bayes" || payload.mode === "simulation")
          ) {
            return { ...prev, mode: payload.mode };
          }
          if (action === "set_prior") {
            const value = pickNumber(payload.prior, payload.value ?? payload.probability);
            if (value === null) return prev;
            return { ...prev, prior: clamp(value, 0, 1) };
          }
          if (action === "set_sensitivity") {
            const value = pickNumber(payload.sensitivity, payload.value ?? payload.probability);
            if (value === null) return prev;
            return { ...prev, sensitivity: clamp(value, 0, 1) };
          }
          if (action === "set_false_positive") {
            const value = pickNumber(
              payload.falsePositive ?? payload.false_positive,
              payload.falsePositiveRate ?? payload.value ?? payload.probability,
            );
            if (value === null) return prev;
            return { ...prev, falsePositive: clamp(value, 0, 1) };
          }
          if (action === "set_samples") {
            const value = pickNumber(payload.samples, payload.count);
            if (value === null) return prev;
            return { ...prev, samples: normalizeSamples(value) };
          }
          if (action === "set_seed") {
            const value = pickNumber(payload.seed, payload.value);
            if (value === null) return prev;
            return { ...prev, seed: normalizeSeed(value) };
          }
          if (action === "run_simulation") {
            const samples = pickNumber(payload.samples, payload.count);
            const seed = finiteNumber(payload.seed);
            return {
              ...prev,
              samples:
                samples !== null
                  ? normalizeSamples(samples)
                  : prev.samples === 0
                    ? 1000
                    : prev.samples,
              seed: seed !== null ? normalizeSeed(seed) : prev.seed,
            };
          }
          if (action === "reset_simulation") {
            return { ...prev, samples: 0 };
          }
          return prev;
        });
      },
      getSnapshot: buildSnapshot,
      checkCondition(expectedCondition: string) {
        return evaluateProbabilityCondition(state, expectedCondition);
      },
    }),
    [buildSnapshot, predictionUnlocked, state],
  );

  const truePositivePer1000 = 1000 * bayes.jointTruePositive;
  const falsePositivePer1000 = 1000 * bayes.jointFalsePositive;
  const falseNegativePer1000 = 1000 * bayes.prior * (1 - bayes.sensitivity);
  const trueNegativePer1000 = 1000 * (1 - bayes.prior) * (1 - bayes.falsePositive);
  const positivePer1000 = truePositivePer1000 + falsePositivePer1000;
  const diseasePer1000 = truePositivePer1000 + falseNegativePer1000;

  const frequencyCells = useMemo(() => {
    const rates = [
      bayes.prior * bayes.sensitivity, // true positive
      (1 - bayes.prior) * bayes.falsePositive, // false positive
      bayes.prior * (1 - bayes.sensitivity), // false negative
      (1 - bayes.prior) * (1 - bayes.falsePositive), // true negative
    ];
    const raw = rates.map((rate) => Math.max(0, rate) * 100);
    const counts = raw.map((value) => Math.floor(value));
    let remaining = Math.max(0, 100 - counts.reduce((sum, value) => sum + value, 0));
    const byRemainder = raw
      .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
      .sort((a, b) => b.fraction - a.fraction || a.index - b.index);
    let cursor = 0;
    while (remaining > 0) {
      counts[byRemainder[cursor % byRemainder.length].index] += 1;
      cursor += 1;
      remaining -= 1;
    }
    const labels = ["TP", "FP", "FN", "TN"] as const;
    const items: string[] = [];
    counts.forEach((count, index) => {
      for (let i = 0; i < count; i += 1) items.push(labels[index]);
    });
    const cells: string[] = Array.from({ length: 100 }, () => "TN");
    for (let k = 0; k < items.length; k += 1) {
      // 37 is coprime with 100, deterministically scattering outcomes across the grid.
      cells[(k * 37 + 11) % 100] = items[k];
    }
    return cells;
  }, [bayes.prior, bayes.sensitivity, bayes.falsePositive]);

  const updateState = (patch: Partial<ProbabilityLabState>, action: string) => {
    if (!predictionUnlocked) return;
    setState((prev) => ({ ...prev, ...patch }));
    setLastAction(action);
  };

  const sim = simulation;
  const maxOutcomeCount = sim
    ? Math.max(1, sim.truePositives, sim.falsePositives, sim.falseNegatives, sim.trueNegatives)
    : 1;
  const maxRate = sim
    ? Math.max(
        0.001,
        sim.observedPositiveRate,
        bayes.positiveRate,
        sim.observedPosterior,
        bayes.posterior,
      )
    : 0.001;

  return (
    <div className="flex flex-col gap-4 w-full">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ToggleGroup
          label="Probability mode"
          value={state.mode}
          options={MODE_OPTIONS}
          disabled={!predictionUnlocked}
          onChange={(value) => updateState({ mode: value }, `switch_mode:${value}`)}
        />
        <button
          type="button"
          disabled={!predictionUnlocked}
          onClick={() => {
            setState(createInitialProbabilityState(cfg));
            setLastAction("reset");
          }}
          className="inline-flex items-center gap-1.5 min-h-9 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-60"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          Reset studio
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-3">
          {state.mode === "bayes" ? (
            <>
              <figure className="border border-slate-200 rounded-xl bg-white p-3 space-y-2">
                <figcaption className="text-xs font-semibold text-slate-800">
                  Probability tree for 1,000 people
                </figcaption>
                <svg
                  viewBox="0 0 520 300"
                  role="img"
                  aria-labelledby="prob-tree-title prob-tree-desc"
                  className="w-full h-auto"
                >
                  <title id="prob-tree-title">Bayes probability tree</title>
                  <desc id="prob-tree-desc">
                    Out of 1,000 people, {diseasePer1000.toFixed(1)} have the condition and{" "}
                    {(1000 - diseasePer1000).toFixed(1)} do not. Among those with the condition,{" "}
                    {truePositivePer1000.toFixed(1)} test positive and {falseNegativePer1000.toFixed(1)} test
                    negative. Among those without the condition, {falsePositivePer1000.toFixed(1)} test positive
                    and {trueNegativePer1000.toFixed(1)} test negative. Total positive tests:{" "}
                    {positivePer1000.toFixed(1)}; probability of the condition given a positive test is{" "}
                    {fmtPercent(bayes.posterior, 2)}.
                  </desc>

                  {/* Root */}
                  <rect x={8} y={126} width={96} height={48} rx={8} fill="#eef2ff" stroke="#4338ca" strokeWidth={1.5} />
                  <text x={56} y={146} textAnchor="middle" className="fill-indigo-950 text-[11px] font-semibold">
                    1,000 people
                  </text>
                  <text x={56} y={162} textAnchor="middle" className="fill-indigo-800 text-[10px] font-mono">
                    prior {fmtPercent(bayes.prior, 1)}
                  </text>

                  {/* Branch lines */}
                  <path d="M104 150 C128 150 126 84 150 84" fill="none" stroke="#64748b" strokeWidth={1.5} />
                  <path d="M104 150 C128 150 126 212 150 212" fill="none" stroke="#64748b" strokeWidth={1.5} />
                  <path d="M260 84 C286 84 286 47 318 47" fill="none" stroke="#64748b" strokeWidth={1.5} />
                  <path d="M260 84 C286 84 286 107 318 107" fill="none" stroke="#64748b" strokeWidth={1.5} />
                  <path d="M260 212 C286 212 286 185 318 185" fill="none" stroke="#64748b" strokeWidth={1.5} />
                  <path d="M260 212 C286 212 286 245 318 245" fill="none" stroke="#64748b" strokeWidth={1.5} />

                  {/* Intermediate nodes */}
                  <rect x={150} y={62} width={110} height={44} rx={8} fill="#f8fafc" stroke="#475569" strokeWidth={1.5} />
                  <text x={205} y={80} textAnchor="middle" className="fill-slate-900 text-[11px] font-semibold">
                    Condition
                  </text>
                  <text x={205} y={95} textAnchor="middle" className="fill-slate-600 text-[10px] font-mono">
                    {diseasePer1000.toFixed(1)} people
                  </text>

                  <rect x={150} y={190} width={110} height={44} rx={8} fill="#f8fafc" stroke="#475569" strokeWidth={1.5} />
                  <text x={205} y={208} textAnchor="middle" className="fill-slate-900 text-[11px] font-semibold">
                    No condition
                  </text>
                  <text x={205} y={223} textAnchor="middle" className="fill-slate-600 text-[10px] font-mono">
                    {(1000 - diseasePer1000).toFixed(1)} people
                  </text>

                  {/* Leaf nodes */}
                  <rect x={318} y={26} width={192} height={42} rx={8} fill="#ecfdf5" stroke="#047857" strokeWidth={1.5} />
                  <text x={328} y={42} className="fill-emerald-950 text-[10px] font-semibold">
                    True positive · test +
                  </text>
                  <text x={328} y={58} className="fill-emerald-900 text-[10px] font-mono">
                    {truePositivePer1000.toFixed(2)} of 1,000
                  </text>

                  <rect x={318} y={86} width={192} height={42} rx={8} fill="#f8fafc" stroke="#64748b" strokeWidth={1.5} />
                  <text x={328} y={102} className="fill-slate-900 text-[10px] font-semibold">
                    False negative · test −
                  </text>
                  <text x={328} y={118} className="fill-slate-700 text-[10px] font-mono">
                    {falseNegativePer1000.toFixed(2)} of 1,000
                  </text>

                  <rect x={318} y={164} width={192} height={42} rx={8} fill="#fff1f2" stroke="#be123c" strokeWidth={1.5} />
                  <text x={328} y={180} className="fill-rose-950 text-[10px] font-semibold">
                    False positive · test +
                  </text>
                  <text x={328} y={196} className="fill-rose-900 text-[10px] font-mono">
                    {falsePositivePer1000.toFixed(2)} of 1,000
                  </text>

                  <rect x={318} y={224} width={192} height={42} rx={8} fill="#f8fafc" stroke="#64748b" strokeWidth={1.5} />
                  <text x={328} y={240} className="fill-slate-900 text-[10px] font-semibold">
                    True negative · test −
                  </text>
                  <text x={328} y={256} className="fill-slate-700 text-[10px] font-mono">
                    {trueNegativePer1000.toFixed(2)} of 1,000
                  </text>

                  <text x={318} y={16} className="fill-slate-600 text-[10px]">
                    Positive tests total: {positivePer1000.toFixed(2)} of 1,000
                  </text>
                </svg>
              </figure>

              <figure className="border border-slate-200 rounded-xl bg-white p-3 space-y-2">
                <figcaption className="text-xs font-semibold text-slate-800">
                  Frequency grid (1,000 people; 100 squares, each ≈ 10 people)
                </figcaption>
                <svg
                  viewBox="0 0 260 260"
                  role="img"
                  aria-labelledby="prob-grid-title prob-grid-desc"
                  className="w-full max-w-[280px] h-auto"
                >
                  <title id="prob-grid-title">Natural frequency 10 by 10 grid</title>
                  <desc id="prob-grid-desc">
                    A 10 by 10 grid of 100 squares representing 1,000 people. Labels: C+ true positives, H+
                    false positives, C− false negatives, H− true negatives. Exact counts are in the confusion
                    matrix table below.
                  </desc>
                  {frequencyCells.map((category, index) => {
                    const row = Math.floor(index / 10);
                    const col = index % 10;
                    const x = 8 + col * 24.4;
                    const y = 8 + row * 24.4;
                    const meta =
                      category === "TP"
                        ? { label: "C+", fill: "#d1fae5", stroke: "#047857", text: "#064e3b" }
                        : category === "FP"
                          ? { label: "H+", fill: "#ffe4e6", stroke: "#be123c", text: "#881337" }
                          : category === "FN"
                            ? { label: "C−", fill: "#e2e8f0", stroke: "#475569", text: "#1e293b" }
                            : { label: "H−", fill: "#eff6ff", stroke: "#2563eb", text: "#1e3a8a" };
                    return (
                      <g key={index}>
                        <rect
                          x={x}
                          y={y}
                          width={22}
                          height={22}
                          rx={3}
                          fill={meta.fill}
                          stroke={meta.stroke}
                          strokeWidth={1}
                        />
                        <text
                          x={x + 11}
                          y={y + 15}
                          textAnchor="middle"
                          className="text-[9px] font-mono font-bold"
                          fill={meta.text}
                        >
                          {meta.label}
                        </text>
                      </g>
                    );
                  })}
                </svg>
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-slate-600">
                  <span>C+ = condition &amp; test positive (true positive)</span>
                  <span>H+ = no condition &amp; test positive (false positive)</span>
                  <span>C− = condition &amp; test negative (false negative)</span>
                  <span>H− = no condition &amp; test negative (true negative)</span>
                </div>
              </figure>

              <div
                role="status"
                aria-live="polite"
                className="border border-emerald-200 rounded-xl bg-emerald-50/60 p-3 text-xs text-emerald-950 leading-relaxed"
              >
                <div className="font-semibold text-emerald-900 mb-0.5">Current result</div>
                <div className="font-mono text-[11px] mb-1">
                  P(condition | positive) = {bayes.jointTruePositive.toFixed(4)} / {bayes.positiveRate.toFixed(4)} ={" "}
                  {bayes.posterior.toFixed(4)} ({fmtPercent(bayes.posterior, 2)})
                </div>
                {bayes.positiveRate === 0 ? (
                  <p className="mb-1 font-semibold text-amber-900">
                    No positive tests possible with these settings; posterior is defined as 0.
                  </p>
                ) : null}
                {describeProbabilityState(state)}
              </div>

              <div className="border border-slate-200 rounded-xl bg-white p-3 overflow-x-auto space-y-2">
                <table className="w-full text-xs text-left">
                  <caption className="text-left text-[11px] font-semibold text-slate-700 mb-1.5">
                    Confusion matrix: natural frequencies per 1,000 people (text alternative to the tree
                    and grid)
                  </caption>
                  <thead>
                    <tr className="text-[10px] uppercase tracking-wide text-slate-500">
                      <th scope="col" className="py-1 pr-2 font-semibold">Group</th>
                      <th scope="col" className="py-1 pr-2 font-semibold text-right">Test positive</th>
                      <th scope="col" className="py-1 pr-2 font-semibold text-right">Test negative</th>
                      <th scope="col" className="py-1 font-semibold text-right">Row total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    <tr>
                      <th scope="row" className="py-1 pr-2 font-medium text-slate-700">Condition present</th>
                      <td className="py-1 pr-2 text-right font-mono">{fmtCount(truePositivePer1000)} (TP)</td>
                      <td className="py-1 pr-2 text-right font-mono">{fmtCount(falseNegativePer1000)} (FN)</td>
                      <td className="py-1 text-right font-mono">{fmtCount(diseasePer1000)}</td>
                    </tr>
                    <tr>
                      <th scope="row" className="py-1 pr-2 font-medium text-slate-700">Condition absent</th>
                      <td className="py-1 pr-2 text-right font-mono">{fmtCount(falsePositivePer1000)} (FP)</td>
                      <td className="py-1 pr-2 text-right font-mono">{fmtCount(trueNegativePer1000)} (TN)</td>
                      <td className="py-1 text-right font-mono">{fmtCount(1000 - diseasePer1000)}</td>
                    </tr>
                    <tr className="font-semibold">
                      <th scope="row" className="py-1 pr-2 text-slate-800">All people</th>
                      <td className="py-1 pr-2 text-right font-mono">{fmtCount(positivePer1000)}</td>
                      <td className="py-1 pr-2 text-right font-mono">
                        {fmtCount(falseNegativePer1000 + trueNegativePer1000)}
                      </td>
                      <td className="py-1 text-right font-mono">1,000.00</td>
                    </tr>
                  </tbody>
                </table>
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-[11px] border-t border-slate-100 pt-2">
                  <div>
                    <dt className="inline text-slate-600">Positive rate P(+) = </dt>
                    <dd className="inline font-mono text-slate-900">
                      {positivePer1000.toFixed(2)} / 1,000 = {fmtPercent(bayes.positiveRate, 2)}
                    </dd>
                  </div>
                  <div>
                    <dt className="inline text-slate-600">Posterior P(condition | +) = </dt>
                    <dd className="inline font-mono text-slate-900">
                      {truePositivePer1000.toFixed(2)} / {positivePer1000.toFixed(2)} ={" "}
                      {bayes.posterior.toFixed(4)} ({fmtPercent(bayes.posterior, 2)})
                    </dd>
                  </div>
                </dl>
              </div>
            </>
          ) : (
            <>
              <figure className="border border-slate-200 rounded-xl bg-white p-3 space-y-2">
                <figcaption className="text-xs font-semibold text-slate-800">
                  Seeded Monte Carlo results (seed {state.seed}, {sim?.samples ?? 0} trials)
                </figcaption>
                {sim && sim.samples > 0 ? (
                  <svg
                    viewBox="0 0 520 250"
                    role="img"
                    aria-labelledby="prob-sim-title prob-sim-desc"
                    className="w-full h-auto"
                  >
                    <title id="prob-sim-title">Simulation outcomes and rates</title>
                    <desc id="prob-sim-desc">
                      Outcome counts: {sim.truePositives} true positives, {sim.falsePositives} false positives,{" "}
                      {sim.falseNegatives} false negatives, {sim.trueNegatives} true negatives. Observed positive
                      rate {fmtPercent(sim.observedPositiveRate, 2)} versus theoretical {fmtPercent(bayes.positiveRate, 2)}.
                      Observed posterior {fmtPercent(sim.observedPosterior, 2)} versus theoretical{" "}
                      {fmtPercent(bayes.posterior, 2)}.
                    </desc>

                    <text x={130} y={18} textAnchor="middle" className="fill-slate-800 text-[11px] font-semibold">
                      Outcome counts
                    </text>
                    <line x1={24} y1={205} x2={240} y2={205} stroke="#475569" strokeWidth={1.5} />
                    {[
                      { label: "TP", value: sim.truePositives, fill: "#047857" },
                      { label: "FP", value: sim.falsePositives, fill: "#be123c" },
                      { label: "FN", value: sim.falseNegatives, fill: "#64748b" },
                      { label: "TN", value: sim.trueNegatives, fill: "#3b82f6" },
                    ].map((item, index) => {
                      const barHeight = Math.max(2, (item.value / maxOutcomeCount) * 140);
                      const x = 38 + index * 50;
                      return (
                        <g key={item.label}>
                          <rect x={x} y={205 - barHeight} width={34} height={barHeight} rx={4} fill={item.fill} />
                          <text x={x + 17} y={205 - barHeight - 7} textAnchor="middle" className="fill-slate-800 text-[10px] font-mono">
                            {item.value}
                          </text>
                          <text x={x + 17} y={222} textAnchor="middle" className="fill-slate-700 text-[10px] font-semibold">
                            {item.label}
                          </text>
                        </g>
                      );
                    })}

                    <text x={390} y={18} textAnchor="middle" className="fill-slate-800 text-[11px] font-semibold">
                      Observed vs theoretical
                    </text>
                    <line x1={274} y1={205} x2={514} y2={205} stroke="#475569" strokeWidth={1.5} />
                    {[
                      { label: "P(+) obs", value: sim.observedPositiveRate, x: 292 },
                      { label: "P(+) theo", value: bayes.positiveRate, x: 348 },
                      { label: "P(D|+) obs", value: sim.observedPosterior, x: 412 },
                      { label: "P(D|+) theo", value: bayes.posterior, x: 468 },
                    ].map((item, index) => {
                      const barHeight = Math.max(2, (item.value / maxRate) * 140);
                      return (
                        <g key={item.label}>
                          <rect
                            x={item.x}
                            y={205 - barHeight}
                            width={30}
                            height={barHeight}
                            rx={4}
                            fill={index % 2 === 0 ? "#4f46e5" : "#ffffff"}
                            stroke="#4f46e5"
                            strokeWidth={1.5}
                            strokeDasharray={index % 2 === 0 ? undefined : "4 3"}
                          />
                          <text x={item.x + 15} y={205 - barHeight - 7} textAnchor="middle" className="fill-slate-800 text-[9px] font-mono">
                            {fmtPercent(item.value, 1)}
                          </text>
                          <text x={item.x + 15} y={222} textAnchor="middle" className="fill-slate-700 text-[8px] font-semibold">
                            {item.label}
                          </text>
                        </g>
                      );
                    })}
                    <text x={292} y={241} className="fill-slate-500 text-[9px]">
                      Solid bars = observed; outlined dashed bars = theoretical
                    </text>
                  </svg>
                ) : (
                  <div className="border border-dashed border-slate-300 rounded-lg p-6 text-center text-xs text-slate-600">
                    No trials yet. Increase the trial count or press a seeded trial preset to
                    simulate with seed {state.seed}.
                  </div>
                )}
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-slate-500">
                  <span>TP = true positive</span>
                  <span>FP = false positive</span>
                  <span>FN = false negative</span>
                  <span>TN = true negative</span>
                </div>
              </figure>

              <div
                role="status"
                aria-live="polite"
                className="border border-emerald-200 rounded-xl bg-emerald-50/60 p-3 text-xs text-emerald-950 leading-relaxed"
              >
                <div className="font-semibold text-emerald-900 mb-0.5">Current result</div>
                {sim && sim.samples > 0 && sim.positives === 0 ? (
                  <p className="mb-1 font-semibold text-amber-900">
                    No positive tests observed in this run; observed posterior is reported as 0.
                  </p>
                ) : null}
                {describeProbabilityState(state)}
              </div>

              <div className="border border-slate-200 rounded-xl bg-white p-3 overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <caption className="text-left text-[11px] font-semibold text-slate-700 mb-1.5">
                    Simulation counts and rates (text alternative to the chart)
                  </caption>
                  <thead>
                    <tr className="text-[10px] uppercase tracking-wide text-slate-500">
                      <th scope="col" className="py-1 pr-2 font-semibold">Quantity</th>
                      <th scope="col" className="py-1 pr-2 font-semibold text-right">Observed</th>
                      <th scope="col" className="py-1 font-semibold text-right">Theoretical</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    <tr>
                      <th scope="row" className="py-1 pr-2 font-medium text-slate-700">True positives</th>
                      <td className="py-1 pr-2 text-right font-mono">{sim?.truePositives ?? 0}</td>
                      <td className="py-1 text-right font-mono">{(sim ? sim.samples * bayes.jointTruePositive : 0).toFixed(2)}</td>
                    </tr>
                    <tr>
                      <th scope="row" className="py-1 pr-2 font-medium text-slate-700">False positives</th>
                      <td className="py-1 pr-2 text-right font-mono">{sim?.falsePositives ?? 0}</td>
                      <td className="py-1 text-right font-mono">{(sim ? sim.samples * bayes.jointFalsePositive : 0).toFixed(2)}</td>
                    </tr>
                    <tr>
                      <th scope="row" className="py-1 pr-2 font-medium text-slate-700">False negatives</th>
                      <td className="py-1 pr-2 text-right font-mono">{sim?.falseNegatives ?? 0}</td>
                      <td className="py-1 text-right font-mono">
                        {(sim ? sim.samples * bayes.prior * (1 - bayes.sensitivity) : 0).toFixed(2)}
                      </td>
                    </tr>
                    <tr>
                      <th scope="row" className="py-1 pr-2 font-medium text-slate-700">True negatives</th>
                      <td className="py-1 pr-2 text-right font-mono">{sim?.trueNegatives ?? 0}</td>
                      <td className="py-1 text-right font-mono">
                        {(sim ? sim.samples * (1 - bayes.prior) * (1 - bayes.falsePositive) : 0).toFixed(2)}
                      </td>
                    </tr>
                    <tr>
                      <th scope="row" className="py-1 pr-2 font-medium text-slate-700">Positive tests</th>
                      <td className="py-1 pr-2 text-right font-mono">{sim?.positives ?? 0}</td>
                      <td className="py-1 text-right font-mono">{(sim ? sim.samples * bayes.positiveRate : 0).toFixed(2)}</td>
                    </tr>
                    <tr>
                      <th scope="row" className="py-1 pr-2 font-medium text-slate-700">Positive rate P(+)</th>
                      <td className="py-1 pr-2 text-right font-mono">{fmtPercent(sim?.observedPositiveRate ?? 0, 2)}</td>
                      <td className="py-1 text-right font-mono">{fmtPercent(bayes.positiveRate, 2)}</td>
                    </tr>
                    <tr>
                      <th scope="row" className="py-1 pr-2 font-medium text-slate-700">Posterior P(condition | +)</th>
                      <td className="py-1 pr-2 text-right font-mono">{fmtPercent(sim?.observedPosterior ?? 0, 2)}</td>
                      <td className="py-1 text-right font-mono">{fmtPercent(bayes.posterior, 2)}</td>
                    </tr>
                    <tr className="font-semibold">
                      <th scope="row" className="py-1 pr-2 text-slate-800">Trials / seed</th>
                      <td className="py-1 pr-2 text-right font-mono">{sim?.samples ?? state.samples}</td>
                      <td className="py-1 text-right font-mono">seed {state.seed}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        <div className="space-y-4">
          <div className="border border-slate-200 rounded-xl bg-white p-4 space-y-4">
            <p className="text-xs text-slate-600">
              Bayes' theorem:{" "}
              <span className="font-mono text-[11px]">
                P(D|+) = P(+|D)P(D) / [P(+|D)P(D) + P(+|¬D)P(¬D)]
              </span>
              . Most positive tests can be false positives when the condition is rare.
            </p>
            <NumericSlider
              label="Prior probability P(condition)"
              value={state.prior}
              min={0}
              max={1}
              step={R.probability.step}
              decimals={3}
              accentClass="accent-rose-600"
              disabled={!predictionUnlocked}
              hint={`= ${fmtPercent(state.prior, 1)} of the population`}
              onChange={(value) => updateState({ prior: value }, "set_prior")}
            />
            <NumericSlider
              label="Sensitivity P(+ | condition)"
              value={state.sensitivity}
              min={0}
              max={1}
              step={R.probability.step}
              decimals={3}
              accentClass="accent-rose-600"
              disabled={!predictionUnlocked}
              hint={`= ${fmtPercent(state.sensitivity, 1)} true-positive rate`}
              onChange={(value) => updateState({ sensitivity: value }, "set_sensitivity")}
            />
            <NumericSlider
              label="False-positive rate P(+ | no condition)"
              value={state.falsePositive}
              min={0}
              max={1}
              step={R.probability.step}
              decimals={3}
              accentClass="accent-rose-600"
              disabled={!predictionUnlocked}
              hint={`= ${fmtPercent(state.falsePositive, 1)} of healthy people test positive`}
              onChange={(value) => updateState({ falsePositive: value }, "set_false_positive")}
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!predictionUnlocked}
                onClick={() =>
                  updateState(
                    { prior: 0.01, sensitivity: 0.99, falsePositive: 0.05 },
                    "preset:rare_disease",
                  )
                }
                className="min-h-9 px-3 py-1.5 text-xs font-medium rounded-lg border border-rose-200 bg-rose-50 text-rose-900 hover:bg-rose-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600 disabled:opacity-60"
              >
                Rare disease preset (1% prior, 99% sens, 5% FPR)
              </button>
            </div>

            {state.mode === "simulation" ? (
              <div className="border-t border-slate-100 pt-4 space-y-4">
                <NumericSlider
                  label="Simulated people (trials)"
                  value={state.samples}
                  min={R.samples.min}
                  max={R.samples.max}
                  step={R.samples.step}
                  decimals={0}
                  accentClass="accent-indigo-600"
                  disabled={!predictionUnlocked}
                  hint="Deterministic for a fixed seed and trial count; 500–10,000 trials approaches the theoretical rates."
                  onChange={(value) =>
                    updateState({ samples: normalizeSamples(value) }, "set_samples")
                  }
                />
                <NumericSlider
                  label="Random seed"
                  value={state.seed}
                  min={R.seed.min}
                  max={R.seed.max}
                  step={1}
                  decimals={0}
                  accentClass="accent-indigo-600"
                  disabled={!predictionUnlocked}
                  hint="Integer in [0, 2,147,483,647]. Same seed + same settings = identical simulated outcomes (mulberry32)."
                  onChange={(value) => updateState({ seed: normalizeSeed(value) }, "set_seed")}
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={!predictionUnlocked}
                    onClick={() =>
                      updateState(
                        { samples: state.samples === 0 ? 1000 : state.samples },
                        "run_simulation",
                      )
                    }
                    className="min-h-9 px-3 py-1.5 text-xs font-medium rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-900 hover:bg-emerald-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:opacity-60"
                  >
                    Run simulation
                  </button>
                  <button
                    type="button"
                    disabled={!predictionUnlocked}
                    onClick={() =>
                      updateState(
                        { seed: typeof cfg.seed === "number" && Number.isFinite(cfg.seed) ? cfg.seed : 42 },
                        "reset_seed",
                      )
                    }
                    className="min-h-9 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-60"
                  >
                    Reset seed
                  </button>
                  {[500, 1000, 5000].map((count) => (
                    <button
                      key={count}
                      type="button"
                      disabled={!predictionUnlocked}
                      onClick={() =>
                        updateState({ samples: count }, `preset:samples_${count}`)
                      }
                      className="min-h-9 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-60"
                    >
                      Run {count.toLocaleString()} trials
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={!predictionUnlocked}
                    onClick={() =>
                      updateState({ seed: 42, samples: 500 }, "preset:seed42_500")
                    }
                    className="min-h-9 px-3 py-1.5 text-xs font-medium rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-900 hover:bg-indigo-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-60"
                  >
                    Seed 42 · 500 trials
                  </button>
                  <button
                    type="button"
                    disabled={!predictionUnlocked}
                    onClick={() => updateState({ samples: 0 }, "reset_simulation")}
                    className="min-h-9 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-600 disabled:opacity-60"
                  >
                    Clear trials
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-[11px] text-slate-500">
                Switch to <span className="font-medium text-slate-700">Seeded simulation</span> to
                compare these theoretical probabilities with observed frequencies from seeded trials.
              </p>
            )}
          </div>

          <p className="text-[11px] text-slate-500 leading-relaxed">
            Simulation note: each trial independently draws whether the simulated person has the
            condition (probability = prior) and whether the test is positive (probability =
            sensitivity if the condition is present, otherwise the false-positive rate). No
            <span className="font-mono"> Math.random()</span> is used; results are reproducible for
            a fixed seed and trial count.
          </p>
        </div>
      </div>
    </div>
  );
}
