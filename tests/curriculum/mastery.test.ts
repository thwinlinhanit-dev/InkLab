import { describe, it, expect } from "vitest";
import {
  evaluateConceptualAnswerLocally,
  evaluateTwoStageMastery,
  getConceptualCheck,
} from "../../src/curriculum/mastery.ts";
import { SEED_TOPICS } from "../../src/curriculum/seed/topics.ts";
import type { ConceptualCheck, Topic } from "../../src/curriculum/schema.ts";

function topicWithoutConceptualCheck(): Topic {
  const { conceptualCheck: _ignored, ...rest } = SEED_TOPICS[0];
  return {
    ...rest,
    id: "test.topic",
    title: "Test Topic",
    evidence: ["Evidence statement one."],
    misconceptions: ["Assuming the idea never changes."],
  };
}

describe("Stage 2 conceptual check", () => {
  it("returns an authored conceptualCheck unchanged when present", () => {
    const authored: ConceptualCheck = {
      type: "multiple-choice",
      question: "Authored question?",
      options: ["A", "B"],
      correctIndex: 1,
    };
    const topic: Topic = { ...topicWithoutConceptualCheck(), conceptualCheck: authored };
    expect(getConceptualCheck(topic)).toBe(authored);
  });

  it("derives a deterministic multiple-choice check when none is authored", () => {
    const topic = topicWithoutConceptualCheck();
    const first = getConceptualCheck(topic);
    const second = getConceptualCheck({ ...topic });
    expect(first.type).toBe("multiple-choice");
    expect(second).toEqual(first);
    if (first.type !== "multiple-choice") throw new Error("expected multiple choice");
    expect(first.options[first.correctIndex]).toBe("True understanding: Evidence statement one.");
    expect(first.options.some((option) => option.includes("Assuming the idea never changes."))).toBe(true);
    expect(first.correctIndex).toBeGreaterThanOrEqual(0);
    expect(first.correctIndex).toBeLessThan(first.options.length);
  });

  it("rotates the correct index without losing the correct option", () => {
    const base = topicWithoutConceptualCheck();
    for (const id of ["a.one", "b.two", "c.three", "d.four", "e.five", "f.six"]) {
      const check = getConceptualCheck({ ...base, id });
      if (check.type !== "multiple-choice") throw new Error("expected multiple choice");
      expect(check.options[check.correctIndex]).toBe("True understanding: Evidence statement one.");
      expect(new Set(check.options).size).toBe(3);
    }
  });

  it("falls back to generic evidence/misconception text when lists are sparse", () => {
    const empty = { ...topicWithoutConceptualCheck(), evidence: [], misconceptions: [] } as unknown as Topic;
    const check = getConceptualCheck(empty);
    if (check.type !== "multiple-choice") throw new Error("expected multiple choice");
    expect(check.options[check.correctIndex]).toContain("Explain the key idea behind Test Topic.");
    expect(check.options.some((o) => o.includes("Memorizing the rule"))).toBe(true);
  });
});

describe("Local conceptual grading", () => {
  const mc: ConceptualCheck = {
    type: "multiple-choice",
    question: "Q",
    options: ["wrong", "right"],
    correctIndex: 1,
    explanation: "Because it is right.",
  };

  it("grades multiple-choice numerically and rejects wrong/non-integer answers", () => {
    expect(evaluateConceptualAnswerLocally(mc, 1)).toMatchObject({
      kind: "deterministic",
      passed: true,
      correctIndex: 1,
      feedback: "Because it is right.",
    });
    expect(evaluateConceptualAnswerLocally(mc, "1")).toMatchObject({ kind: "deterministic", passed: true });
    expect(evaluateConceptualAnswerLocally(mc, 0)).toMatchObject({ kind: "deterministic", passed: false, correctIndex: 1 });
    expect(evaluateConceptualAnswerLocally(mc, 1.5)).toMatchObject({ kind: "deterministic", passed: false });
    expect(evaluateConceptualAnswerLocally({ ...mc, explanation: undefined }, 1)).toMatchObject({
      passed: true,
      feedback: "Conceptual check passed.",
    });
  });

  it("requires a complete sentence for short answers and defers grading to the server route", () => {
    const short: ConceptualCheck = { type: "short-answer", question: "Explain why." };
    expect(evaluateConceptualAnswerLocally(short, "short")).toMatchObject({
      kind: "deterministic",
      passed: false,
    });
    expect(evaluateConceptualAnswerLocally(short, "        ")).toMatchObject({ kind: "deterministic", passed: false });
    expect(evaluateConceptualAnswerLocally(short, "  1234567  ")).toMatchObject({ kind: "deterministic", passed: false });
    expect(evaluateConceptualAnswerLocally(short, "Because the variable is rebound to a new object.")).toEqual({
      kind: "needs-ai",
    });
  });
});

describe("Two-stage mastery gate", () => {
  it("awards mastery only when both lab and conceptual stages pass", () => {
    expect(evaluateTwoStageMastery({ labPassed: false, conceptualPassed: false })).toEqual({
      mastered: false,
      stage: "lab",
    });
    expect(evaluateTwoStageMastery({ labPassed: false, conceptualPassed: true })).toEqual({
      mastered: false,
      stage: "lab",
    });
    expect(evaluateTwoStageMastery({ labPassed: true, conceptualPassed: false })).toEqual({
      mastered: false,
      stage: "conceptual",
    });
    expect(evaluateTwoStageMastery({ labPassed: true, conceptualPassed: true })).toEqual({
      mastered: true,
      stage: "complete",
    });
  });
});
