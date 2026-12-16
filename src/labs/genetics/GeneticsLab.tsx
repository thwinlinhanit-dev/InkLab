import { useCallback, useEffect, useImperativeHandle, useMemo, useState, type Ref } from "react";
import { RotateCcw } from "lucide-react";
import type { Topic } from "../../curriculum/schema.ts";
import { NumericSlider, ToggleGroup } from "../../components/LabControls.tsx";
import type { LabController, LabStateSnapshot } from "../registry.ts";
import {
  GENOTYPES,
  GENETICS_RANGES,
  computeGeneticsDerived,
  createInitialGeneticsState,
  describeGeneticsState,
  evaluateGeneticsCondition,
  type GeneticsLabState,
  type GeneticsMode,
  type Genotype,
  type InheritanceMode,
} from "./genetics-logic.ts";

interface Props {
  topic: Topic;
  ref?: Ref<LabController>;
  onStateChange?: (snapshot: LabStateSnapshot) => void;
  predictionUnlocked?: boolean;
}

const MODE_OPTIONS: ReadonlyArray<{ value: GeneticsMode; label: string }> = [
  { value: "punnett", label: "Punnett cross" },
  { value: "pedigree", label: "Pedigree identification" },
];

const GENOTYPE_OPTIONS: ReadonlyArray<{ value: Genotype; label: string }> = GENOTYPES.map((genotype) => ({
  value: genotype,
  label: genotype,
}));

const INHERITANCE_OPTIONS: ReadonlyArray<{ value: InheritanceMode; label: string }> = [
  { value: "autosomal_recessive", label: "Autosomal recessive" },
  { value: "autosomal_dominant", label: "Autosomal dominant" },
];

function fmtPercent(value: number, digits = 1): string {
  return `${(value * 100).toFixed(digits)}%`;
}

function parseFiniteNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function parseGenotypeCommand(value: unknown): Genotype | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (trimmed.length !== 2) return null;
  const alleles = trimmed.split("");
  if (!alleles.every((allele) => allele === "A" || allele === "a")) return null;
  const uppercaseCount = alleles.filter((allele) => allele === "A").length;
  return uppercaseCount === 2 ? "AA" : uppercaseCount === 1 ? "Aa" : "aa";
}

function isAffected(cell: Genotype, mode: InheritanceMode): boolean {
  return mode === "autosomal_recessive" ? cell === "aa" : cell !== "aa";
}

function phenotypeLabel(cell: Genotype, mode: InheritanceMode): string {
  const affected = isAffected(cell, mode);
  if (mode === "autosomal_recessive") {
    return affected ? "affected (aa)" : "unaffected (A_)";
  }
  return affected ? "affected (A_)" : "unaffected (aa)";
}

function genotypeLabel(genotype: Genotype): string {
  if (genotype === "AA") return "homozygous dominant";
  if (genotype === "Aa") return "heterozygous carrier";
  return "homozygous recessive";
}

const PEDIGREE_ROWS: ReadonlyArray<{
  id: string;
  sex: "male" | "female";
  parents: string;
  phenotype: "unaffected" | "affected";
  inference: string;
}> = [
  { id: "I-1", sex: "male", parents: "founder", phenotype: "unaffected", inference: "obligate carrier (Aa) if recessive" },
  { id: "I-2", sex: "female", parents: "founder", phenotype: "unaffected", inference: "obligate carrier (Aa) if recessive" },
  { id: "II-1", sex: "female", parents: "I-1 × I-2", phenotype: "affected", inference: "aa if recessive" },
  { id: "II-2", sex: "male", parents: "I-1 × I-2", phenotype: "unaffected", inference: "AA or Aa; 2/3 carrier probability" },
  { id: "II-3", sex: "female", parents: "I-1 × I-2", phenotype: "unaffected", inference: "AA or Aa; 2/3 carrier probability" },
];

export function GeneticsLab({ topic, ref, onStateChange, predictionUnlocked = true }: Props) {
  const cfg = topic.initialLabConfig ?? {};
  const [state, setState] = useState<GeneticsLabState>(() => createInitialGeneticsState(cfg));
  const [lastAction, setLastAction] = useState("loaded_topic");

  useEffect(() => {
    setState(createInitialGeneticsState(topic.initialLabConfig ?? {}));
    setLastAction("loaded_topic");
  }, [topic.id, topic.initialLabConfig]);

  const derived = useMemo(() => computeGeneticsDerived(state), [state]);

  const buildSnapshot = useCallback((): LabStateSnapshot => {
    return {
      labId: "genetics",
      summaryText: describeGeneticsState(state),
      structuredState: {
        ...state,
        punnett: derived.punnett.cells,
        genotypeCounts: derived.genotypeCounts,
        phenotype_ratio: derived.phenotypeRatio,
        phenotypeRatio: derived.phenotypeRatio,
        carrier_probability: derived.carrierProbability,
        carrierProbability: derived.carrierProbability,
        affected_count: derived.simulation.affectedCount,
        affectedCount: derived.simulation.affectedCount,
        inheritance_mode: state.inheritanceMode,
        affectedProbability: derived.affectedProbability,
        dominantCount: derived.dominantCount,
        recessiveCount: derived.recessiveCount,
        punnettComplete: derived.punnettComplete,
        simulation: derived.simulation,
      },
      lastUserAction: lastAction,
      error: null,
    };
  }, [derived, lastAction, state]);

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
            return createInitialGeneticsState({ ...prev, ...restored });
          }
          if (action === "set_mode") {
            if (payload.mode === "punnett" || payload.mode === "pedigree") {
              return { ...prev, mode: payload.mode };
            }
            return prev;
          }
          if (action === "set_parent1" || action === "set_parent2") {
            const value = payload.parent ?? payload.genotype ?? payload.value;
            const parsed = parseGenotypeCommand(value);
            if (parsed === null) return prev;
            return {
              ...prev,
              [action === "set_parent1" ? "parent1" : "parent2"]: parsed,
            };
          }
          if (action === "set_inheritance_mode") {
            const mode = payload.mode ?? payload.inheritanceMode ?? payload.value;
            if (mode === "autosomal_recessive" || mode === "autosomal_dominant") {
              return { ...prev, inheritanceMode: mode };
            }
            return prev;
          }
          if (action === "set_offspring_count" || action === "run_simulation") {
            const value = parseFiniteNumber(
              payload.offspringCount ?? payload.count ?? payload.samples ?? payload.value,
            );
            if (action === "run_simulation" && value === null) {
              return { ...prev, seed: (prev.seed + 1) % (GENETICS_RANGES.seed.max + 1) };
            }
            if (value === null) return prev;
            return createInitialGeneticsState({ ...prev, offspringCount: value });
          }
          if (action === "set_seed") {
            const value = parseFiniteNumber(payload.seed ?? payload.value);
            if (value === null) return prev;
            return createInitialGeneticsState({ ...prev, seed: value });
          }
          if (action === "reset_simulation") {
            return { ...prev, offspringCount: 100, seed: 42 };
          }
          return prev;
        });
      },
      getSnapshot: buildSnapshot,
      checkCondition(expectedCondition: string) {
        return evaluateGeneticsCondition(state, expectedCondition);
      },
    }),
    [buildSnapshot, predictionUnlocked, state],
  );

  const updateState = (patch: Partial<GeneticsLabState>, action: string) => {
    if (!predictionUnlocked) return;
    setLastAction(action);
    setState((prev) => createInitialGeneticsState({ ...prev, ...patch }));
  };

  const resetSimulation = () => {
    if (!predictionUnlocked) return;
    setLastAction("reset_simulation");
    setState((prev) => ({ ...prev, offspringCount: 100, seed: 42 }));
  };

  const punnettSvgCells = derived.punnett.cells;
  const parent1Gametes = [state.parent1[0], state.parent1[1]];
  const parent2Gametes = [state.parent2[0], state.parent2[1]];
  const sim = derived.simulation;
  const affectedWidth =
    sim.offspringCount > 0 ? Math.max(2, (sim.affectedCount / sim.offspringCount) * 300) : 0;
  const unaffectedWidth =
    sim.offspringCount > 0 ? Math.max(2, (sim.unaffectedCount / sim.offspringCount) * 300) : 0;

  const ratioText =
    derived.phenotypeRatio === null
      ? "all dominant (no recessive outcomes)"
      : `${derived.dominantCount}:${derived.recessiveCount} (${derived.phenotypeRatio.toFixed(3)} : 1 dominant:recessive)`;
  const carrierText =
    state.inheritanceMode === "autosomal_recessive"
      ? `${derived.carrierProbability.toFixed(3)}${Math.abs(derived.carrierProbability - 2 / 3) < 0.002 ? " (2/3)" : ""}`
      : "not applicable for autosomal dominant";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-600">
          Predict inheritance from parents, then use a family tree to infer the mode of inheritance.
        </p>
        <button
          type="button"
          onClick={resetSimulation}
          disabled={!predictionUnlocked}
          className="inline-flex items-center gap-1.5 min-h-9 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-60"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          Reset simulation
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] gap-4">
        <div className="space-y-4">
          <section className="border border-slate-200 rounded-xl bg-white p-3 space-y-3">
            <h3 className="text-sm font-semibold text-slate-800">Genetics controls</h3>
            <ToggleGroup
              label="Lab mode"
              value={state.mode}
              options={MODE_OPTIONS}
              onChange={(mode) => updateState({ mode }, "set_mode")}
              disabled={!predictionUnlocked}
            />
            {state.mode === "punnett" ? (
              <>
                <ToggleGroup
                  label="Parent 1 genotype"
                  value={state.parent1}
                  options={GENOTYPE_OPTIONS}
                  onChange={(parent1) => updateState({ parent1 }, "set_parent1")}
                  disabled={!predictionUnlocked}
                />
                <p className="text-[11px] text-slate-500 -mt-1">
                  Parent 1: {genotypeLabel(state.parent1)} ({state.parent1})
                </p>
                <ToggleGroup
                  label="Parent 2 genotype"
                  value={state.parent2}
                  options={GENOTYPE_OPTIONS}
                  onChange={(parent2) => updateState({ parent2 }, "set_parent2")}
                  disabled={!predictionUnlocked}
                />
                <p className="text-[11px] text-slate-500 -mt-1">
                  Parent 2: {genotypeLabel(state.parent2)} ({state.parent2})
                </p>
                <ToggleGroup
                  label="Inheritance model"
                  value={state.inheritanceMode}
                  options={INHERITANCE_OPTIONS}
                  onChange={(inheritanceMode) =>
                    updateState({ inheritanceMode }, "set_inheritance_mode")
                  }
                  disabled={!predictionUnlocked}
                />
                <NumericSlider
                  label="Offspring count"
                  value={state.offspringCount}
                  min={GENETICS_RANGES.offspringCount.min}
                  max={GENETICS_RANGES.offspringCount.max}
                  step={GENETICS_RANGES.offspringCount.step}
                  decimals={0}
                  unit="offspring"
                  onChange={(offspringCount) =>
                    updateState({ offspringCount }, "set_offspring_count")
                  }
                  disabled={!predictionUnlocked}
                  hint="Each simulated offspring independently draws one of the four equally likely Punnett outcomes."
                />
                <NumericSlider
                  label="Seed"
                  value={state.seed}
                  min={GENETICS_RANGES.seed.min}
                  max={GENETICS_RANGES.seed.max}
                  step={GENETICS_RANGES.seed.step}
                  decimals={0}
                  onChange={(seed) => updateState({ seed }, "set_seed")}
                  disabled={!predictionUnlocked}
                  hint="Same seed and offspring count always produce the same simulated offspring."
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={!predictionUnlocked}
                    onClick={() => {
                      if (!predictionUnlocked) return;
                      setLastAction("run_simulation");
                      setState((prev) => ({
                        ...prev,
                        seed: (prev.seed + 1) % (GENETICS_RANGES.seed.max + 1),
                      }));
                    }}
                    className="min-h-9 px-3 py-1.5 text-xs font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-60"
                  >
                    Simulate with next seed
                  </button>
                  <button
                    type="button"
                    disabled={!predictionUnlocked}
                    onClick={resetSimulation}
                    className="min-h-9 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-60"
                  >
                    Simulate 100 offspring (seed 42)
                  </button>
                </div>
              </>
            ) : (
              <>
                <ToggleGroup
                  label="Inheritance hypothesis"
                  value={state.inheritanceMode}
                  options={INHERITANCE_OPTIONS}
                  onChange={(inheritanceMode) =>
                    updateState({ inheritanceMode }, "set_inheritance_mode")
                  }
                  disabled={!predictionUnlocked}
                />
                <p className="text-[11px] text-slate-500">
                  Use the pedigree evidence on the right. Select the hypothesis that can explain an affected child
                  born to two unaffected parents.
                </p>
              </>
            )}
          </section>
        </div>

        <div className="space-y-4">
          {state.mode === "punnett" ? (
            <>
              <figure className="border border-slate-200 rounded-xl bg-white p-3 space-y-2">
                <figcaption className="text-xs font-semibold text-slate-800">
                  Punnett square: {state.parent1} × {state.parent2}
                </figcaption>
                <svg
                  viewBox="0 0 440 330"
                  role="img"
                  aria-labelledby="genetics-punnett-title genetics-punnett-desc"
                  className="w-full h-auto border border-slate-100 rounded-lg bg-slate-50"
                >
                  <title id="genetics-punnett-title">Punnett square diagram</title>
                  <desc id="genetics-punnett-desc">
                    {`A Punnett square for ${state.parent1} crossed with ${state.parent2}. Parent 2 gametes ${parent2Gametes.join(" and ")} across the top; parent 1 gametes ${parent1Gametes.join(" and ")} down the left. Four equally likely offspring cells: ${punnettSvgCells.map((cell) => `${cell} ${phenotypeLabel(cell, state.inheritanceMode)}`).join("; ")}. Genotype counts AA=${derived.genotypeCounts.AA}, Aa=${derived.genotypeCounts.Aa}, aa=${derived.genotypeCounts.aa}. Exact counts are in the table below.`}
                  </desc>
                  <text x={270} y={20} textAnchor="middle" className="fill-slate-800 text-[11px] font-semibold">
                    Parent 2 gametes
                  </text>
                  <text x={16} y={150} className="fill-slate-800 text-[11px] font-semibold">
                    Parent 1
                  </text>
                  <text x={16} y={166} className="fill-slate-800 text-[11px] font-semibold">
                    gametes
                  </text>
                  {parent2Gametes.map((allele, col) => (
                    <text
                      key={`top-${col}`}
                      x={130 + col * 140}
                      y={46}
                      textAnchor="middle"
                      className="fill-indigo-800 text-sm font-mono font-bold"
                    >
                      {allele}
                    </text>
                  ))}
                  {parent1Gametes.map((allele, row) => (
                    <text
                      key={`left-${row}`}
                      x={80}
                      y={104 + row * 96}
                      textAnchor="middle"
                      className="fill-indigo-800 text-sm font-mono font-bold"
                    >
                      {allele}
                    </text>
                  ))}
                  {punnettSvgCells.map((cell, index) => {
                    const row = Math.floor(index / 2);
                    const col = index % 2;
                    const x = 100 + col * 140;
                    const y = 62 + row * 96;
                    const affected = isAffected(cell, state.inheritanceMode);
                    return (
                      <g key={index}>
                        <rect
                          x={x}
                          y={y}
                          width={128}
                          height={82}
                          rx={8}
                          fill={affected ? "#fee2e2" : "#dcfce7"}
                          stroke={affected ? "#be123c" : "#047857"}
                          strokeWidth={1.5}
                        />
                        <text
                          x={x + 64}
                          y={y + 34}
                          textAnchor="middle"
                          className="fill-slate-900 text-lg font-mono font-bold"
                        >
                          {cell}
                        </text>
                        <text
                          x={x + 64}
                          y={y + 57}
                          textAnchor="middle"
                          className={`text-[10px] font-semibold ${affected ? "fill-rose-800" : "fill-emerald-800"}`}
                        >
                          {affected ? "affected" : "unaffected"}
                        </text>
                        <text
                          x={x + 64}
                          y={y + 72}
                          textAnchor="middle"
                          className="fill-slate-600 text-[9px]"
                        >
                          {state.inheritanceMode === "autosomal_recessive"
                            ? cell === "aa"
                              ? "homozygous recessive"
                              : cell === "AA"
                                ? "homozygous dominant"
                                : "heterozygous carrier"
                            : cell === "aa"
                              ? "homozygous recessive"
                              : cell === "AA"
                                ? "homozygous dominant"
                                : "heterozygous"}
                        </text>
                      </g>
                    );
                  })}
                  <text x={270} y={284} textAnchor="middle" className="fill-slate-700 text-[10px] font-semibold">
                    Each cell is equally likely (1/4).
                  </text>
                  <text x={270} y={302} textAnchor="middle" className="fill-slate-600 text-[10px]">
                    Phenotype ratio: {ratioText}
                  </text>
                  <text x={270} y={319} textAnchor="middle" className="fill-slate-600 text-[10px]">
                    Affected = {state.inheritanceMode === "autosomal_recessive" ? "aa" : "AA or Aa"}
                  </text>
                </svg>
              </figure>

              <figure className="border border-slate-200 rounded-xl bg-white p-3 space-y-2">
                <figcaption className="text-xs font-semibold text-slate-800">
                  Seeded offspring simulation: {sim.offspringCount} offspring, seed {sim.seed}
                </figcaption>
                {sim.offspringCount > 0 ? (
                  <svg
                    viewBox="0 0 460 170"
                    role="img"
                    aria-labelledby="genetics-sim-title genetics-sim-desc"
                    className="w-full h-auto border border-slate-100 rounded-lg bg-slate-50"
                  >
                    <title id="genetics-sim-title">Simulated offspring outcomes bar</title>
                    <desc id="genetics-sim-desc">
                      {`Of ${sim.offspringCount} simulated offspring (seed ${sim.seed}), ${sim.affectedCount} are affected and ${sim.unaffectedCount} are unaffected. Observed affected rate ${fmtPercent(sim.observedAffectedRate)} versus theoretical ${fmtPercent(sim.theoreticalAffectedProbability)}. Exact counts are in the table below.`}
                    </desc>
                    <text x={230} y={22} textAnchor="middle" className="fill-slate-800 text-[11px] font-semibold">
                      Simulated offspring outcomes ({sim.offspringCount} offspring)
                    </text>
                    <rect x={80} y={50} width={300} height={40} rx={6} fill="#f8fafc" stroke="#94a3b8" />
                    {sim.affectedCount > 0 ? (
                      <rect x={80} y={50} width={affectedWidth} height={40} fill="#fecdd3" stroke="#be123c" />
                    ) : null}
                    {sim.unaffectedCount > 0 ? (
                      <rect
                        x={80 + affectedWidth}
                        y={50}
                        width={unaffectedWidth}
                        height={40}
                        fill="#bbf7d0"
                        stroke="#047857"
                      />
                    ) : null}
                    <text x={230} y={110} textAnchor="middle" className="fill-slate-800 text-[11px] font-mono">
                      affected {sim.affectedCount} ({fmtPercent(sim.observedAffectedRate)}) · unaffected{" "}
                      {sim.unaffectedCount} ({fmtPercent(1 - sim.observedAffectedRate)})
                    </text>
                    <text x={230} y={132} textAnchor="middle" className="fill-slate-600 text-[10px]">
                      Theoretical affected probability: {fmtPercent(sim.theoreticalAffectedProbability)}
                    </text>
                    <text x={230} y={154} textAnchor="middle" className="fill-slate-500 text-[9px]">
                      Rose segment = affected; green segment = unaffected (labels give exact counts)
                    </text>
                  </svg>
                ) : (
                  <p className="border border-dashed border-slate-300 rounded-lg p-4 text-xs text-slate-600">
                    No offspring simulated yet. Increase the offspring count to sample this cross.
                  </p>
                )}
              </figure>

              <div
                role="status"
                aria-live="polite"
                className="border border-emerald-200 rounded-xl bg-emerald-50/60 p-3 text-xs text-emerald-950 leading-relaxed"
              >
                <div className="font-semibold text-emerald-900 mb-0.5">Current result</div>
                <div className="font-mono text-[11px] mb-1">
                  {state.parent1} × {state.parent2} → AA {derived.genotypeCounts.AA} · Aa{" "}
                  {derived.genotypeCounts.Aa} · aa {derived.genotypeCounts.aa} · phenotype ratio {ratioText} ·
                  carrier probability {carrierText}
                </div>
                <p>{describeGeneticsState(state)}</p>
              </div>

              <div className="border border-slate-200 rounded-xl bg-white p-3 overflow-x-auto space-y-3">
                <table className="w-full text-xs text-left">
                  <caption className="text-left text-[11px] font-semibold text-slate-700 mb-1.5">
                    Punnett square genotypes and probabilities (text alternative to the diagram)
                  </caption>
                  <thead>
                    <tr className="text-[10px] uppercase tracking-wide text-slate-500">
                      <th scope="col" className="py-1 pr-2 font-semibold">Genotype</th>
                      <th scope="col" className="py-1 pr-2 font-semibold">Outcome count</th>
                      <th scope="col" className="py-1 pr-2 font-semibold">Probability</th>
                      <th scope="col" className="py-1 font-semibold">Phenotype ({state.inheritanceMode === "autosomal_recessive" ? "recessive affected" : "dominant affected"})</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {GENOTYPES.map((genotype) => {
                      const count = derived.genotypeCounts[genotype];
                      return (
                        <tr key={genotype}>
                          <th scope="row" className="py-1 pr-2 font-mono font-medium text-slate-700">
                            {genotype} ({genotypeLabel(genotype)})
                          </th>
                          <td className="py-1 pr-2 font-mono">{count} / 4</td>
                          <td className="py-1 pr-2 font-mono">{fmtPercent(count / 4)}</td>
                          <td className="py-1 text-slate-700">
                            {phenotypeLabel(genotype, state.inheritanceMode)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                <table className="w-full text-xs text-left">
                  <caption className="text-left text-[11px] font-semibold text-slate-700 mb-1.5">
                    Simulated offspring counts and rates (text alternative to the bar)
                  </caption>
                  <thead>
                    <tr className="text-[10px] uppercase tracking-wide text-slate-500">
                      <th scope="col" className="py-1 pr-2 font-semibold">Category</th>
                      <th scope="col" className="py-1 pr-2 font-semibold text-right">Count</th>
                      <th scope="col" className="py-1 font-semibold text-right">Observed rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    <tr>
                      <th scope="row" className="py-1 pr-2 font-medium text-slate-700">Affected</th>
                      <td className="py-1 pr-2 text-right font-mono">{sim.affectedCount}</td>
                      <td className="py-1 text-right font-mono">{fmtPercent(sim.observedAffectedRate)}</td>
                    </tr>
                    <tr>
                      <th scope="row" className="py-1 pr-2 font-medium text-slate-700">Unaffected</th>
                      <td className="py-1 pr-2 text-right font-mono">{sim.unaffectedCount}</td>
                      <td className="py-1 text-right font-mono">
                        {fmtPercent(sim.offspringCount > 0 ? 1 - sim.observedAffectedRate : 0)}
                      </td>
                    </tr>
                    <tr>
                      <th scope="row" className="py-1 pr-2 font-medium text-slate-700">Theoretical affected probability</th>
                      <td className="py-1 pr-2 text-right font-mono">—</td>
                      <td className="py-1 text-right font-mono">{fmtPercent(sim.theoreticalAffectedProbability)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <>
              <figure className="border border-slate-200 rounded-xl bg-white p-3 space-y-2">
                <figcaption className="text-xs font-semibold text-slate-800">
                  Pedigree evidence: family with an affected child
                </figcaption>
                <svg
                  viewBox="0 0 460 300"
                  role="img"
                  aria-labelledby="genetics-pedigree-title genetics-pedigree-desc"
                  className="w-full h-auto border border-slate-100 rounded-lg bg-slate-50"
                >
                  <title id="genetics-pedigree-title">Three-generation pedigree diagram</title>
                  <desc id="genetics-pedigree-desc">
                    Generation I: unaffected father I-1 (square) and unaffected mother I-2 (circle) are connected as
                    parents. Generation II: their three children are affected daughter II-1 (filled circle labeled
                    affected), unaffected son II-2 (open square labeled unaffected), and unaffected daughter II-3
                    (open circle labeled unaffected). Two unaffected parents have an affected child. A table below
                    lists every individual and their phenotype. Squares = male, circles = female; open = unaffected,
                    filled + text label = affected.
                  </desc>
                  <text x={230} y={18} textAnchor="middle" className="fill-slate-700 text-[10px] font-semibold">
                    Generation I — parents
                  </text>
                  <line x1={190} y1={54} x2={270} y2={54} stroke="#475569" strokeWidth={2} />
                  <line x1={230} y1={54} x2={230} y2={86} stroke="#475569" strokeWidth={2} />
                  <line x1={130} y1={86} x2={330} y2={86} stroke="#475569" strokeWidth={2} />
                  {[130, 230, 330].map((x) => (
                    <line key={x} x1={x} y1={86} x2={x} y2={122} stroke="#475569" strokeWidth={2} />
                  ))}
                  <rect x={164} y={34} width={40} height={40} rx={4} fill="#ffffff" stroke="#334155" strokeWidth={2} />
                  <circle cx={286} cy={54} r={20} fill="#ffffff" stroke="#334155" strokeWidth={2} />
                  <text x={150} y={102} textAnchor="middle" className="fill-slate-700 text-[9px] font-semibold">
                    I-1 unaffected male
                  </text>
                  <text x={316} y={102} textAnchor="middle" className="fill-slate-700 text-[9px] font-semibold">
                    I-2 unaffected female
                  </text>
                  <text x={230} y={114} textAnchor="middle" className="fill-slate-700 text-[10px] font-semibold">
                    Generation II — children
                  </text>
                  <circle cx={130} cy={142} r={20} fill="#fecdd3" stroke="#be123c" strokeWidth={2} />
                  <text x={130} y={147} textAnchor="middle" className="fill-rose-900 text-[9px] font-bold">
                    aff.
                  </text>
                  <rect x={210} y={122} width={40} height={40} rx={4} fill="#ffffff" stroke="#334155" strokeWidth={2} />
                  <circle cx={330} cy={142} r={20} fill="#ffffff" stroke="#334155" strokeWidth={2} />
                  <text x={130} y={182} textAnchor="middle" className="fill-rose-900 text-[9px] font-semibold">
                    II-1 affected female
                  </text>
                  <text x={230} y={182} textAnchor="middle" className="fill-slate-700 text-[9px] font-semibold">
                    II-2 unaffected male
                  </text>
                  <text x={330} y={182} textAnchor="middle" className="fill-slate-700 text-[9px] font-semibold">
                    II-3 unaffected female
                  </text>
                  <line x1={60} y1={206} x2={400} y2={206} stroke="#cbd5e1" strokeWidth={1} strokeDasharray="4 4" />
                  <text x={230} y={228} textAnchor="middle" className="fill-slate-800 text-[10px] font-semibold">
                    Key clue: two unaffected parents (I-1 and I-2) have an affected child (II-1).
                  </text>
                  <text x={230} y={246} textAnchor="middle" className="fill-slate-600 text-[9px]">
                    Square = male; circle = female. Open shape = unaffected; filled shape labeled aff. = affected.
                  </text>
                  <text x={230} y={264} textAnchor="middle" className="fill-slate-600 text-[9px]">
                    Unaffected siblings II-2 and II-3 each have a 2/3 chance of being a carrier if the trait is recessive.
                  </text>
                  <text x={230} y={284} textAnchor="middle" className="fill-slate-500 text-[9px]">
                    Full individual list is in the pedigree table below.
                  </text>
                </svg>
              </figure>

              <div
                role="status"
                aria-live="polite"
                className="border border-emerald-200 rounded-xl bg-emerald-50/60 p-3 text-xs text-emerald-950 leading-relaxed"
              >
                <div className="font-semibold text-emerald-900 mb-0.5">Current result</div>
                <div className="font-mono text-[11px] mb-1">
                  Selected hypothesis: {state.inheritanceMode === "autosomal_recessive" ? "autosomal recessive" : "autosomal dominant"}
                </div>
                <p>{describeGeneticsState(state)}</p>
                {state.inheritanceMode === "autosomal_recessive" ? (
                  <p className="mt-1">
                    Consistent with autosomal recessive: both unaffected parents can be heterozygous carriers (Aa),
                    giving each child a 1/4 chance of being affected (aa).
                  </p>
                ) : (
                  <p className="mt-1">
                    Not consistent with autosomal dominant under complete dominance: an affected child needs an
                    affected parent, so two unaffected parents cannot produce an affected child.
                  </p>
                )}
              </div>

              <div className="border border-slate-200 rounded-xl bg-white p-3 overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <caption className="text-left text-[11px] font-semibold text-slate-700 mb-1.5">
                    Pedigree individuals and evidence (text alternative to the diagram)
                  </caption>
                  <thead>
                    <tr className="text-[10px] uppercase tracking-wide text-slate-500">
                      <th scope="col" className="py-1 pr-2 font-semibold">Individual</th>
                      <th scope="col" className="py-1 pr-2 font-semibold">Sex</th>
                      <th scope="col" className="py-1 pr-2 font-semibold">Parents</th>
                      <th scope="col" className="py-1 pr-2 font-semibold">Phenotype</th>
                      <th scope="col" className="py-1 font-semibold">Note under a recessive model</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {PEDIGREE_ROWS.map((row) => (
                      <tr key={row.id}>
                        <th scope="row" className="py-1 pr-2 font-mono font-medium text-slate-700">
                          {row.id}
                        </th>
                        <td className="py-1 pr-2 capitalize">{row.sex}</td>
                        <td className="py-1 pr-2">{row.parents}</td>
                        <td className="py-1 pr-2">{row.phenotype}</td>
                        <td className="py-1 text-slate-600">{row.inference}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>

      <p className="text-[11px] text-slate-500 leading-relaxed">
        Scope note: single-gene autosomal Mendelian traits with complete dominance (autosomal recessive and autosomal
        dominant models only). Sex-linked traits, epistasis, and mutation are out of scope. Simulated offspring use a
        seeded deterministic PRNG, so identical controls always produce identical counts. Carrier probability is
        reported among unaffected siblings under the autosomal recessive model.
      </p>
    </div>
  );
}
