import { z } from "zod";
import type { Topic } from "../../curriculum/schema.ts";
import { generateStructuredJson } from "../llm.ts";

export const ConceptualGradeSchema = z.object({
  passed: z.boolean(),
  feedback: z.string().min(1).max(400),
  score: z.number().min(0).max(1),
});
export type ConceptualGrade = z.infer<typeof ConceptualGradeSchema>;

export const CONCEPTUAL_GRADE_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    passed: { type: "boolean" },
    feedback: { type: "string" },
    score: { type: "number" },
  },
  required: ["passed", "score", "feedback"],
};

export const GRADE_SYSTEM_INSTRUCTION = `You are a strict but encouraging STEM tutor grading a learner's one-sentence explanation of a concept.
Return ONLY JSON matching the schema: { "passed": boolean, "score": number (0..1), "feedback": string }.
Grade "passed" true only when the learner's answer demonstrates the core causal mechanism in the rubric/sample answer, not merely restating the question or naming a result. Accept equivalent phrasing and concise answers. If the answer is off-topic, empty, or repeats a known misconception, return passed=false with one targeted sentence of feedback.`;

export async function gradeConceptualAnswer(params: {
  topic: Topic;
  question: string;
  answer: string;
  rubric?: string;
  sampleAnswer?: string;
}): Promise<{ grade: ConceptualGrade; inputChars: number; outputChars: number }> {
  const userPrompt = `Topic: ${params.topic.title}
Concept: ${params.topic.description}
Known Misconceptions: ${params.topic.misconceptions.join(" | ")}
Question: ${params.question}
${params.rubric ? `Rubric: ${params.rubric}` : ""}
${params.sampleAnswer ? `Sample strong answer: ${params.sampleAnswer}` : ""}
Learner answer: "${params.answer}"`;

  const result = await generateStructuredJson({
    systemInstruction: GRADE_SYSTEM_INSTRUCTION,
    userPrompt,
    jsonSchema: CONCEPTUAL_GRADE_JSON_SCHEMA,
    zodSchema: ConceptualGradeSchema,
  });

  return {
    grade: result.data,
    inputChars: result.inputChars,
    outputChars: result.outputChars,
  };
}
