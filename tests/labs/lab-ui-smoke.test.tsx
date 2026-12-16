import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { Topic } from "../../src/curriculum/schema.ts";
import { SEED_TOPICS } from "../../src/curriculum/seed/topics.ts";
import { PredictionGate } from "../../src/components/PredictionGate.tsx";
import { ChemistryBenchLab } from "../../src/labs/chemistry-bench/ChemistryBenchLab.tsx";
import { RayOpticsLab } from "../../src/labs/ray-optics/RayOpticsLab.tsx";
import { ProbabilityBayesLab } from "../../src/labs/probability-bayes/ProbabilityBayesLab.tsx";
import { LinearAlgebraLab } from "../../src/labs/linear-algebra/LinearAlgebraLab.tsx";
import { GeneticsLab } from "../../src/labs/genetics/GeneticsLab.tsx";
import { DigitalLogicLab } from "../../src/labs/digital-logic/DigitalLogicLab.tsx";
import { AlgorithmsLab } from "../../src/labs/algorithms/AlgorithmsLab.tsx";
import { SqlQueryLab } from "../../src/labs/sql-query/SqlQueryLab.tsx";

function topicById(id: string): Topic {
  const topic = SEED_TOPICS.find((item) => item.id === id);
  if (!topic) throw new Error(`missing seed topic ${id}`);
  return topic;
}

function withConfig(topic: Topic, initialLabConfig: Record<string, unknown>): Topic {
  return { ...topic, initialLabConfig: { ...topic.initialLabConfig, ...initialLabConfig } };
}

function disabledCount(markup: string): number {
  return (markup.match(/ disabled=""/g) ?? []).length;
}

describe("new lab UI server-render smoke + accessibility contract", () => {
  it("renders every Chemistry Bench mode with numeric controls, live result, table, and diagram description", () => {
    const dilution = renderToStaticMarkup(
      <ChemistryBenchLab topic={topicById("chem.solutions.dilution")} predictionUnlocked />,
    );
    expect(dilution).toContain('aria-live="polite"');
    expect(dilution).toContain("<table");
    expect(dilution).toContain("<caption");
    expect(dilution).toContain('type="range"');
    expect(dilution).toContain('type="number"');
    expect(dilution).toContain("exact value");
    expect(dilution).toContain("<title");
    expect(dilution).toContain("<desc");
    expect(dilution).toContain("Dilution factor");
    expect(dilution).toContain("Scope note:");
    expect(dilution).not.toContain("Jump to equivalence");

    const ph = renderToStaticMarkup(
      <ChemistryBenchLab topic={topicById("chem.acids.strong_ph")} predictionUnlocked />,
    );
    expect(ph).toContain("Solution kind");
    expect(ph).toContain("Dominant ion");
    expect(ph).toContain("Strong acid");

    const titration = renderToStaticMarkup(
      <ChemistryBenchLab topic={topicById("chem.acids.titration")} predictionUnlocked />,
    );
    expect(titration).toContain("At equivalence:");
    expect(titration).toContain("Equivalence volume");
    expect(titration).toContain("Added base volume");
    expect(titration).not.toContain("Jump to equivalence");

    const locked = renderToStaticMarkup(
      <ChemistryBenchLab topic={topicById("chem.solutions.dilution")} predictionUnlocked={false} />,
    );
    expect(disabledCount(locked)).toBeGreaterThan(0);
    expect(disabledCount(locked)).toBeGreaterThan(disabledCount(dilution));
  });

  it("renders Ray Optics real, virtual, and infinity cases with controls, live result, and table alternative", () => {
    const thinLens = renderToStaticMarkup(
      <RayOpticsLab topic={topicById("phys.optics.thin_lens")} predictionUnlocked />,
    );
    expect(thinLens).toContain('aria-live="polite"');
    expect(thinLens).toContain("<table");
    expect(thinLens).toContain("<caption");
    expect(thinLens).toContain('type="range"');
    expect(thinLens).toContain('type="number"');
    expect(thinLens).toContain('type="checkbox"');
    expect(thinLens).toContain("Align screen to real image");
    expect(thinLens).toContain("Show principal rays");
    expect(thinLens).toContain("<title");
    expect(thinLens).toContain("<desc");
    expect(thinLens).toContain("Scope note:");
    expect(thinLens).toContain("Image character");

    const virtual = renderToStaticMarkup(
      <RayOpticsLab
        topic={withConfig(topicById("phys.optics.magnifier"), { objectDistanceCm: 5, focalLengthCm: 10, lensType: "convex" })}
        predictionUnlocked
      />,
    );
    expect(virtual).toContain("Virtual image (dashed)");
    expect(virtual).toContain("virtual, upright");

    const atInfinity = renderToStaticMarkup(
      <RayOpticsLab
        topic={withConfig(topicById("phys.optics.thin_lens"), { objectDistanceCm: 10, focalLengthCm: 10, lensType: "convex" })}
        predictionUnlocked
      />,
    );
    expect(atInfinity).toContain("Image at infinity");
    expect(atInfinity).toContain("At infinity (no finite image)");

    const locked = renderToStaticMarkup(
      <RayOpticsLab topic={topicById("phys.optics.thin_lens")} predictionUnlocked={false} />,
    );
    expect(disabledCount(locked)).toBeGreaterThan(disabledCount(thinLens));
  });

  it("renders Probability & Bayes modes, grid/table alternatives, warnings, and locked controls", () => {
    const bayes = renderToStaticMarkup(
      <ProbabilityBayesLab topic={topicById("math.prob.bayes_rare")} predictionUnlocked />,
    );
    expect(bayes).toContain('aria-live="polite"');
    expect(bayes).toContain("<table");
    expect(bayes).toContain("<caption");
    expect(bayes).toContain('type="range"');
    expect(bayes).toContain('type="number"');
    expect(bayes).toContain("Probability tree for 1,000 people");
    expect(bayes).toContain("Frequency grid");
    expect(bayes).toContain("Confusion matrix");
    expect(bayes).toContain("C+");
    expect(bayes).toContain("H+");
    expect(bayes).toContain("<title");
    expect(bayes).toContain("<desc");

    const simulation = renderToStaticMarkup(
      <ProbabilityBayesLab
        topic={withConfig(topicById("math.prob.simulation_convergence"), { samples: 500 })}
        predictionUnlocked
      />,
    );
    expect(simulation).toContain("Seeded Monte Carlo results");
    expect(simulation).toContain("Simulation outcomes and rates");
    expect(simulation).toContain("Simulation counts and rates");
    expect(simulation).toContain("Run simulation");
    expect(simulation).toContain("Reset seed");
    expect(simulation).toContain("Seed 42");

    const empty = renderToStaticMarkup(
      <ProbabilityBayesLab topic={topicById("math.prob.simulation_convergence")} predictionUnlocked />,
    );
    expect(empty).toContain("No trials yet.");

    const noPositiveBayes = renderToStaticMarkup(
      <ProbabilityBayesLab
        topic={withConfig(topicById("math.prob.bayes_rare"), {
          mode: "bayes",
          prior: 0.5,
          sensitivity: 0,
          falsePositive: 0,
        })}
        predictionUnlocked
      />,
    );
    expect(noPositiveBayes).toContain("No positive tests possible");

    const noPositiveSimulation = renderToStaticMarkup(
      <ProbabilityBayesLab
        topic={withConfig(topicById("math.prob.simulation_convergence"), {
          mode: "simulation",
          prior: 0,
          sensitivity: 0,
          falsePositive: 0,
          samples: 100,
        })}
        predictionUnlocked
      />,
    );
    expect(noPositiveSimulation).toContain("No positive tests observed");

    const locked = renderToStaticMarkup(
      <ProbabilityBayesLab topic={topicById("math.prob.bayes_rare")} predictionUnlocked={false} />,
    );
    expect(disabledCount(locked)).toBeGreaterThan(disabledCount(bayes));
  });

  it("renders Linear Algebra Transform Lab with matrix controls, diagram description, table, and locked state", () => {
    const transform = renderToStaticMarkup(
      <LinearAlgebraLab topic={topicById("math.linalg.shear")} predictionUnlocked />,
    );
    expect(transform).toContain('aria-live="polite"');
    expect(transform).toContain("<table");
    expect(transform).toContain("<caption");
    expect(transform).toContain('type="range"');
    expect(transform).toContain('type="number"');
    expect(transform).toContain('type="checkbox"');
    expect(transform).toContain("Matrix M");
    expect(transform).toContain("Show real eigenvector directions");
    expect(transform).toContain("Reset transform");
    expect(transform).toContain("Transformed unit square and basis vectors");
    expect(transform).toContain("<title");
    expect(transform).toContain("<desc");
    expect(transform).toContain("Scope note:");
    expect(transform).toContain("det(M)");
    expect(transform).toContain("Unit-square area scale");

    const compose = renderToStaticMarkup(
      <LinearAlgebraLab
        topic={withConfig(topicById("math.linalg.shear"), { mode: "compose", order: "NM" })}
        predictionUnlocked
      />,
    );
    expect(compose).toContain("Matrix N (second transform)");
    expect(compose).toContain("Composition order");
    expect(compose).toContain("Composition matrices for order NM");
    expect(compose).toContain("N·M (M first, then N)");

    const complexEigen = renderToStaticMarkup(
      <LinearAlgebraLab topic={topicById("math.linalg.eigenvalues")} predictionUnlocked />,
    );
    expect(complexEigen).toContain("complex eigenvalues (no real eigenvectors)");

    const locked = renderToStaticMarkup(
      <LinearAlgebraLab topic={topicById("math.linalg.shear")} predictionUnlocked={false} />,
    );
    expect(disabledCount(locked)).toBeGreaterThan(disabledCount(transform));
  });

  it("renders Genetics & Pedigree Lab Punnett, simulation, pedigree, empty, and locked states", () => {
    const punnett = renderToStaticMarkup(
      <GeneticsLab
        topic={withConfig(topicById("bio.genetics.punnett_monohybrid"), {
          parent1: "Aa",
          parent2: "Aa",
        })}
        predictionUnlocked
      />,
    );
    expect(punnett).toContain('aria-live="polite"');
    expect(punnett).toContain("<table");
    expect(punnett).toContain("<caption");
    expect(punnett).toContain('type="range"');
    expect(punnett).toContain('type="number"');
    expect(punnett).toContain("Parent 1 genotype");
    expect(punnett).toContain("Parent 2 genotype");
    expect(punnett).toContain("Inheritance model");
    expect(punnett).toContain("Offspring count");
    expect(punnett).toContain("Seed");
    expect(punnett).toContain("Punnett square diagram");
    expect(punnett).toContain("Simulated offspring outcomes");
    expect(punnett).toContain("3:1");
    expect(punnett).toContain("0.667");
    expect(punnett).toContain("<title");
    expect(punnett).toContain("<desc");
    expect(punnett).toContain("Scope note:");

    const empty = renderToStaticMarkup(
      <GeneticsLab
        topic={withConfig(topicById("bio.genetics.punnett_monohybrid"), { offspringCount: 0 })}
        predictionUnlocked
      />,
    );
    expect(empty).toContain("No offspring simulated yet.");

    const pedigree = renderToStaticMarkup(
      <GeneticsLab
        topic={withConfig(topicById("bio.genetics.pedigree_recessive"), {
          mode: "pedigree",
          inheritanceMode: "autosomal_recessive",
        })}
        predictionUnlocked
      />,
    );
    expect(pedigree).toContain("Pedigree evidence");
    expect(pedigree).toContain("Inheritance hypothesis");
    expect(pedigree).toContain("two unaffected parents");
    expect(pedigree).toContain("affected child");
    expect(pedigree).toContain("Pedigree individuals and evidence");
    expect(pedigree).toContain("Generation I");

    const locked = renderToStaticMarkup(
      <GeneticsLab topic={topicById("bio.genetics.punnett_monohybrid")} predictionUnlocked={false} />,
    );
    expect(disabledCount(locked)).toBeGreaterThan(disabledCount(punnett));
  });

  it("renders Digital Logic Lab gates, truth table, wires, and locked state accessibly", () => {
    const logic = renderToStaticMarkup(
      <DigitalLogicLab topic={topicById("cs.logic.xor_gates")} predictionUnlocked />,
    );
    expect(logic).toContain('aria-live="polite"');
    expect(logic).toContain("<table");
    expect(logic).toContain("<caption");
    expect(logic).toContain("Add AND");
    expect(logic).toContain("Verify truth table");
    expect(logic).toContain("out wire source");
    expect(logic).toContain("carry wire source");
    expect(logic).toContain("Truth table for the current circuit");
    expect(logic).toContain("Scope note:");

    const locked = renderToStaticMarkup(
      <DigitalLogicLab topic={topicById("cs.logic.xor_gates")} predictionUnlocked={false} />,
    );
    expect(disabledCount(locked)).toBeGreaterThan(disabledCount(logic));
  });

  it("renders Algorithms Lab controls, counters, and trace table accessibly", () => {
    const binary = renderToStaticMarkup(
      <AlgorithmsLab topic={topicById("cs.algo.binary_search")} predictionUnlocked />,
    );
    expect(binary).toContain('aria-live="polite"');
    expect(binary).toContain("<table");
    expect(binary).toContain("<caption");
    expect(binary).toContain("Algorithm");
    expect(binary).toContain("Target value");
    expect(binary).toContain("Complexity");
    expect(binary).toContain("Scope note:");

    const bfs = renderToStaticMarkup(
      <AlgorithmsLab topic={topicById("cs.algo.bfs")} predictionUnlocked />,
    );
    expect(bfs).toContain("Start node");
    expect(bfs).toContain("Target node");
    expect(bfs).toContain("Graph traversal");

    const locked = renderToStaticMarkup(
      <AlgorithmsLab topic={topicById("cs.algo.binary_search")} predictionUnlocked={false} />,
    );
    expect(disabledCount(locked)).toBeGreaterThan(disabledCount(binary));
  });

  it("renders SQL Query Lab schema, editor, result table, and expected diff accessibly", () => {
    const sql = renderToStaticMarkup(
      <SqlQueryLab topic={topicById("cs.sql.filter_sort")} predictionUnlocked />,
    );
    expect(sql).toContain('aria-live="polite"');
    expect(sql).toContain("<table");
    expect(sql).toContain("<caption");
    expect(sql).toContain("Schema browser");
    expect(sql).toContain("Query editor");
    expect(sql).toContain("Run query");
    expect(sql).toContain("Expected-vs-actual diff");
    expect(sql).toContain("customers");
    expect(sql).toContain("Scope note:");

    const locked = renderToStaticMarkup(
      <SqlQueryLab topic={topicById("cs.sql.filter_sort")} predictionUnlocked={false} />,
    );
    expect(disabledCount(locked)).toBeGreaterThan(disabledCount(sql));
  });

  it("renders the shared PredictionGate unanswered, correct, and incorrect states accessibly", () => {
    const check = {
      question: "Predict the outcome",
      options: ["First option", "Second option"],
      correctIndex: 1,
      explanation: "Second option matches the model.",
    };
    const unanswered = renderToStaticMarkup(
      <PredictionGate check={check} answer={null} onAnswer={() => {}} />,
    );
    expect(unanswered).toContain('aria-label="Prediction options"');
    expect(unanswered).toContain('aria-pressed="false"');
    expect(unanswered).toContain("Pick an answer to unlock the interactive lab");
    expect(disabledCount(unanswered)).toBe(0);
    expect(unanswered).not.toContain("Second option matches the model.");

    const correct = renderToStaticMarkup(
      <PredictionGate check={check} answer={1} onAnswer={() => {}} />,
    );
    expect(correct).toContain('role="status"');
    expect(correct).toContain('aria-live="polite"');
    expect(correct).toContain("Prediction confirmed - lab unlocked");
    expect(correct).toContain("(correct answer)");
    expect(correct).toContain("Second option matches the model.");
    expect(disabledCount(correct)).toBe(2);

    const incorrect = renderToStaticMarkup(
      <PredictionGate check={check} answer={0} onAnswer={() => {}} />,
    );
    expect(incorrect).toContain("Prediction recorded - test it in the lab to see why");
    expect(incorrect).toContain("(your answer)");
    expect(incorrect).toContain("(correct answer)");
    expect(incorrect).toContain('aria-pressed="true"');
  });
});
