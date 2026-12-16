import type { ConceptualCheck, Topic } from "./schema.ts";

function stableHash(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash * 31 + input.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

function deterministicRotate<T>(items: T[], correctIndex: number, offset: number): {
  items: T[];
  correctIndex: number;
} {
  const rotated = [...items];
  for (let i = 0; i < offset; i += 1) {
    rotated.push(rotated.shift() as T);
  }
  const rotatedCorrect = (correctIndex - offset + items.length * 10) % items.length;
  return { items: rotated, correctIndex: rotatedCorrect };
}

/**
 * Returns the topic's authored conceptual check, or derives a deterministic
 * multiple-choice check from its evidence/misconceptions. This guarantees every
 * topic has a Stage 2 check without requiring AI grading.
 */
export function getConceptualCheck(topic: Topic): ConceptualCheck {
  if (topic.conceptualCheck) return topic.conceptualCheck;

  const evidence = (topic.evidence[0] ?? `Explain the key idea behind ${topic.title}.`).trim();
  const misconception = (
    topic.misconceptions[0] ?? `Memorizing the rule without understanding why it works for ${topic.title}.`
  ).trim();
  const genericDistractor = `The behavior of ${topic.title} is fixed and cannot be observed by changing the lab inputs.`;

  const correctText = `True understanding: ${evidence}`;
  const options = [correctText, `Misconception: ${misconception}`, genericDistractor];
  const offset = stableHash(topic.id) % options.length;
  const rotated = deterministicRotate(options, 0, offset);
  return {
    type: "multiple-choice",
    question: `Which statement best demonstrates understanding of "${topic.title}"?`,
    options: rotated.items,
    correctIndex: rotated.correctIndex,
    explanation: "Review the evidence and misconceptions for this topic in the lab.",
  };
}

export interface LocalConceptualVerdict {
  /** deterministic = graded locally, needs-ai = short-answer awaiting server AI grading */
  kind: "deterministic" | "needs-ai";
  passed?: boolean;
  correctIndex?: number;
  feedback?: string;
}

export function evaluateConceptualAnswerLocally(
  check: ConceptualCheck,
  answer: string | number,
): LocalConceptualVerdict {
  if (check.type === "multiple-choice") {
    const picked = typeof answer === "number" ? answer : Number(answer);
    const passed = Number.isInteger(picked) && picked === check.correctIndex;
    return {
      kind: "deterministic",
      passed,
      correctIndex: check.correctIndex,
      feedback: passed
        ? check.explanation || "Conceptual check passed."
        : `Not quite yet. Re-examine the lab evidence and try again.`,
    };
  }
  const trimmed = typeof answer === "string" ? answer.trim() : "";
  if (trimmed.length < 8) {
    return {
      kind: "deterministic",
      passed: false,
      feedback: "Write a complete one-sentence explanation (at least 8 characters).",
    };
  }
  return { kind: "needs-ai" };
}

/**
 * Combines the two mastery stages. Mastery is granted only when BOTH the live
 * lab condition and the conceptual micro-check pass.
 */
export function evaluateTwoStageMastery(params: {
  labPassed: boolean;
  conceptualPassed: boolean;
}): { mastered: boolean; stage: "lab" | "conceptual" | "complete" } {
  if (!params.labPassed) return { mastered: false, stage: "lab" };
  if (!params.conceptualPassed) return { mastered: false, stage: "conceptual" };
  return { mastered: true, stage: "complete" };
}
