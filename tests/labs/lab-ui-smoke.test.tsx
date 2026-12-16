import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { Topic } from "../../src/curriculum/schema.ts";
import { SEED_TOPICS } from "../../src/curriculum/seed/topics.ts";
import { PredictionGate } from "../../src/components/PredictionGate.tsx";
import { ChemistryBenchLab } from "../../src/labs/chemistry-bench/ChemistryBenchLab.tsx";
import { RayOpticsLab } from "../../src/labs/ray-optics/RayOpticsLab.tsx";
import { ProbabilityBayesLab } from "../../src/labs/probability-bayes/ProbabilityBayesLab.tsx";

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
