import { z } from "zod";
import {
  DependencyEdgeSchema,
  LAB_IDS,
  TopicSchema,
  type DependencyEdge,
  type LabId,
  type Topic,
} from "../../curriculum/schema.ts";
import { validateConditionForLab } from "../../labs/condition-catalog.ts";
import { LAB_MANIFESTS } from "../../labs/manifests.ts";
import { generateStructuredJson } from "../llm.ts";

const GeneratedTopicBundleSchema = z
  .object({
    topic: TopicSchema,
    prerequisiteEdge: DependencyEdgeSchema.nullable().optional(),
  })
  .superRefine((value, ctx) => {
    const { topic } = value;
    const conditions: Array<{ path: string; condition: string }> = [
      { path: "assessmentCondition", condition: topic.assessmentCondition },
      ...(topic.quickChecks ?? []).map((qc, idx) => ({
        path: `quickChecks.${idx}.expectedCondition`,
        condition: qc.expectedCondition,
      })),
    ];
    for (const item of conditions) {
      const check = validateConditionForLab(topic.labId, item.condition);
      if (!check.valid) {
        ctx.addIssue({
          code: "custom",
          path: ["topic", item.path],
          message: `Condition "${item.condition}" is not supported by lab "${topic.labId}" (${[
            ...check.unknownVerbs.map((v) => `unknown verb: ${v}`),
            ...check.malformedAtoms,
          ].join("; ")})`,
        });
      }
    }
  });

export const GENERATED_TOPIC_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    topic: {
      type: "object",
      properties: {
        id: { type: "string" },
        slug: { type: "string" },
        title: { type: "string" },
        subject: { type: "string", enum: ["python", "math", "science", "cs", "general"] },
        type: { type: "string", enum: ["conceptual", "procedural", "representational"] },
        ageRange: { type: "array", items: { type: "number" } },
        description: { type: "string" },
        labId: { type: "string", enum: [...LAB_IDS] },
        initialLabConfig: {
          type: "object",
          properties: {
            code: { type: "string" },
            targetLine: { type: "number" },
            mode: { type: "string" },
            slices: { type: "number" },
            radius: { type: "number" },
            slope: { type: "number" },
            intercept: { type: "number" },
            angleDeg: { type: "number" },
            speed: { type: "number" },
            gravity: { type: "number" },
            lengthM: { type: "number" },
            releaseDeg: { type: "number" },
            freq1: { type: "number" },
            freq2: { type: "number" },
            phaseDeg: { type: "number" },
            curveA: { type: "number" },
            pointX: { type: "number" },
            rectangles: { type: "number" },
            voltage: { type: "number" },
            r1: { type: "number" },
            r2: { type: "number" },
            r3: { type: "number" },
            topology: { type: "string" },
            switchClosed: { type: "boolean" },
            gate: { type: "string" },
            inputA: { type: "boolean" },
            inputB: { type: "boolean" },
            mu: { type: "number" },
            sigma: { type: "number" },
            z: { type: "number" },
            points: { type: "array", items: { type: "object" } },
            demandShift: { type: "number" },
            supplyShift: { type: "number" },
            selectedNote: { type: "string" },
            selectedKey: { type: "string" },
            reflection: { type: "string" },
            restitution: { type: "number" },
            m1: { type: "number" },
            m2: { type: "number" },
            stockMolarity: { type: "number" },
            stockVolumeMl: { type: "number" },
            finalVolumeMl: { type: "number" },
            solutionKind: { type: "string", enum: ["strong-acid", "strong-base"] },
            phMolarity: { type: "number" },
            analyteMolarity: { type: "number" },
            analyteVolumeMl: { type: "number" },
            titrantMolarity: { type: "number" },
            titrantVolumeMl: { type: "number" },
            lensType: { type: "string", enum: ["convex", "concave"] },
            focalLengthCm: { type: "number" },
            objectDistanceCm: { type: "number" },
            objectHeightCm: { type: "number" },
            screenDistanceCm: { type: "number" },
            raysVisible: { type: "boolean" },
            prior: { type: "number" },
            sensitivity: { type: "number" },
            falsePositive: { type: "number" },
            samples: { type: "number" },
            seed: { type: "number" },
            m00: { type: "number" },
            m01: { type: "number" },
            m10: { type: "number" },
            m11: { type: "number" },
            n00: { type: "number" },
            n01: { type: "number" },
            n10: { type: "number" },
            n11: { type: "number" },
            order: { type: "string", enum: ["MN", "NM"] },
            parent1: { type: "string", enum: ["AA", "Aa", "aa"] },
            parent2: { type: "string", enum: ["AA", "Aa", "aa"] },
            inheritanceMode: {
              type: "string",
              enum: ["autosomal_recessive", "autosomal_dominant"],
            },
            offspringCount: { type: "number" },
            initialPreset: { type: "string", enum: ["or_only", "xor_no_carry", "nand_xor_redundant"] },
            gates: { type: "array", items: { type: "object" } },
            wires: { type: "object" },
            truthTableComplete: { type: "boolean" },
            algorithm: { type: "string", enum: ["binary_search", "bubble_sort", "bfs"] },
            array: { type: "array", items: { type: "number" } },
            start: { type: "string" },
            query: { type: "string" },
            initialQuery: { type: "string" },
            annotations: { type: "number" },
          },
        },
        evidence: { type: "array", items: { type: "string" } },
        misconceptions: { type: "array", items: { type: "string" } },
        assessmentPrompt: { type: "string" },
        assessmentCondition: { type: "string" },
        sampleQuestion: { type: "string" },
        quickChecks: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              prompt: { type: "string" },
              expectedCondition: { type: "string" },
              hint: { type: "string" },
            },
            required: ["id", "prompt", "expectedCondition", "hint"],
          },
        },
        conceptualCheck: {
          type: "object",
          properties: {
            type: { type: "string", enum: ["multiple-choice"] },
            question: { type: "string" },
            options: { type: "array", items: { type: "string" } },
            correctIndex: { type: "number" },
            explanation: { type: "string" },
          },
          required: ["type", "question", "options", "correctIndex"],
        },
        predictionCheck: {
          type: "object",
          properties: {
            question: { type: "string" },
            options: { type: "array", items: { type: "string" } },
            correctIndex: { type: "number" },
            explanation: { type: "string" },
          },
          required: ["question", "options", "correctIndex"],
        },
      },
      required: [
        "id",
        "slug",
        "title",
        "subject",
        "type",
        "ageRange",
        "description",
        "labId",
        "initialLabConfig",
        "evidence",
        "misconceptions",
        "assessmentPrompt",
        "assessmentCondition",
      ],
    },
    prerequisiteEdge: {
      type: "object",
      properties: {
        topicId: { type: "string" },
        prerequisiteId: { type: "string" },
        strength: { type: "string", enum: ["hard", "soft"] },
        reason: { type: "string" },
      },
      required: ["topicId", "prerequisiteId", "strength", "reason"],
    },
  },
  required: ["topic"],
};

export function deduplicateTopicIdentity(params: {
  id: string;
  slug: string;
  existingTopicIds: string[];
  existingTopicSlugs?: string[];
}): { id: string; slug: string } {
  const usedIds = new Set(params.existingTopicIds);
  // Include IDs as a defensive fallback for older callers that do not send
  // a separate slug list yet.
  const usedSlugs = new Set([...params.existingTopicIds, ...(params.existingTopicSlugs ?? [])]);

  let id = params.id;
  let idSuffix = 2;
  while (usedIds.has(id)) {
    id = `${params.id}-${idSuffix}`;
    idSuffix += 1;
  }

  let slug = params.slug;
  let slugSuffix = 2;
  while (usedSlugs.has(slug)) {
    slug = `${params.slug}-${slugSuffix}`;
    slugSuffix += 1;
  }

  return { id, slug };
}

const LAB_PROMPT_SECTIONS = LAB_MANIFESTS.map(
  (manifest, index) => `${index + 1}. labId: "${manifest.id}" ${manifest.generatePrompt}`,
).join("\n");

export const GENERATE_TOPIC_SYSTEM_INSTRUCTION = `You design interactive STEM learning topics for InkLab.
Given a user learning prompt, output ONLY valid JSON containing a single "topic" and an optional "prerequisiteEdge".

Available Labs & Valid Condition Verbs (EVERY assessmentCondition and quickChecks[].expectedCondition MUST use only verbs listed for the chosen lab; join atoms with &&, ||, or parentheses; && binds tighter than ||):
${LAB_PROMPT_SECTIONS}

Rules:
- Use a unique kebab-case slug and dot-separated id (e.g. "custom.py.swap" / "custom-py-swap").
- ageRange must have exactly 2 numbers, e.g. [13, 99].
- Include 2 concise evidence bullets, 2 realistic misconceptions, and 1-2 quickChecks whose expectedCondition is achievable by interacting with the lab.
- Include a "conceptualCheck" multiple-choice question (with 3-4 options) that tests understanding rather than slider copying.
- Include a "predictionCheck" multiple-choice question when a single quick prediction makes sense before exploring.
- If linking prerequisiteEdge, prerequisiteId MUST be one of the existingTopicIds provided (${"{existingTopicIds}"}) with strength "soft" so it never locks the user out immediately, and topicId must equal topic.id.`;
export async function generateCustomTopic(params: {
  prompt: string;
  preferredLabId?: LabId;
  existingTopicIds: string[];
  existingTopicSlugs?: string[];
}): Promise<{ topic: Topic; prerequisiteEdge?: DependencyEdge | null; inputChars: number; outputChars: number }> {
  const systemInstruction = GENERATE_TOPIC_SYSTEM_INSTRUCTION.replace(
    "{existingTopicIds}",
    params.existingTopicIds.join(", "),
  );

  const userPrompt = `Create an interactive InkLab topic for: "${params.prompt}"
${params.preferredLabId ? `Preferred labId: ${params.preferredLabId}` : "Choose the best matching labId."}
Existing topic IDs: ${params.existingTopicIds.join(", ")}`;

  const result = await generateStructuredJson({
    systemInstruction,
    userPrompt,
    jsonSchema: GENERATED_TOPIC_JSON_SCHEMA,
    zodSchema: GeneratedTopicBundleSchema,
  });

  const uniqueIdentity = deduplicateTopicIdentity({
    id: result.data.topic.id,
    slug: result.data.topic.slug,
    existingTopicIds: params.existingTopicIds,
    existingTopicSlugs: params.existingTopicSlugs,
  });
  const topic: Topic = {
    ...result.data.topic,
    id: uniqueIdentity.id,
    slug: uniqueIdentity.slug,
  };

  const edge = result.data.prerequisiteEdge;
  const safeEdge =
    edge && params.existingTopicIds.includes(edge.prerequisiteId)
      ? { ...edge, topicId: topic.id }
      : null;

  return {
    topic,
    prerequisiteEdge: safeEdge,
    inputChars: result.inputChars,
    outputChars: result.outputChars,
  };
}
