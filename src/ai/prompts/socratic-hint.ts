import type { Topic } from "../../curriculum/schema.ts";
import { HintResponseSchema, type HintResponse } from "../../engine/beat-schema.ts";
import type { LabStateSnapshot } from "../../labs/registry.ts";
import { generateStructuredJson } from "../llm.ts";

const HINT_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    hint: { type: "string" },
    misconceptionAddressed: { type: "string" },
    suggestedAction: { type: "string" },
  },
  required: ["hint", "suggestedAction"],
};

export async function generateSocraticHint(params: {
  topic: Topic;
  labSnapshot: LabStateSnapshot;
  learnerNote?: string;
}): Promise<{ hint: HintResponse; inputChars: number; outputChars: number }> {
  const systemInstruction = `You are InkLab's Socratic Hint coach.
Never spoil the final answer directly. Instead, examine the learner's live lab state and the topic's known misconceptions, then give ONE short, encouraging, targeted nudge (<= 2 sentences) plus a concrete next interaction to try in the lab.`;

  const userPrompt = `Topic: ${params.topic.title}
Assessment Goal: ${params.topic.assessmentPrompt}
Known Misconceptions: ${params.topic.misconceptions.join(" | ")}
Live Lab Summary: ${params.labSnapshot.summaryText}
Live Lab State: ${JSON.stringify(params.labSnapshot.structuredState).slice(0, 1200)}
Last User Action: ${params.labSnapshot.lastUserAction ?? "unknown"}
${params.learnerNote ? `Learner note: ${params.learnerNote}` : ""}`;

  const result = await generateStructuredJson({
    systemInstruction,
    userPrompt,
    jsonSchema: HINT_JSON_SCHEMA,
    zodSchema: HintResponseSchema,
  });

  return {
    hint: result.data,
    inputChars: result.inputChars,
    outputChars: result.outputChars,
  };
}
