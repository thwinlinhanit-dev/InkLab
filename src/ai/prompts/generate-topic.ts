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

const GENERATED_TOPIC_JSON_SCHEMA: Record<string, unknown> = {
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

export const GENERATE_TOPIC_SYSTEM_INSTRUCTION = `You design interactive STEM learning topics for InkLab.
Given a user learning prompt, output ONLY valid JSON containing a single "topic" and an optional "prerequisiteEdge".

Available Labs & Valid Condition Verbs (EVERY assessmentCondition and quickChecks[].expectedCondition MUST use only verbs listed for the chosen lab; join atoms with && or ||):
1. labId: "python-trace" (subject: "python" or "cs"):
   - initialLabConfig: { "code": "<4-8 line valid Python using assignment, lists, slicing, range(), for loops, if/else, append, print, functions>", "targetLine": number? }
   - Condition verbs: "var_equals:name=val", "var_len:name=3", "aliased_same_heap:a,b", "distinct_heap:a,b", "stdout_contains:text", "line_gte:2", "step_gte:2", "var_exists:name", "frame_depth_gte:2".
2. labId: "visual-math" (subject: "math"):
   - initialLabConfig: { "mode": "circle-slice"|"linear-slope"|"unit-circle"|"calculus", slices?, radius?, slope?, intercept?, angleDeg?, curveA?, pointX?, rectangles? }
   - Condition verbs: "mode_is:calculus", "slices_gte:24", "radius_gte:3", "slope_lte:-1", "slope_gte:2", "intercept_gte:2", "intercept_lte:4", "angle_between:120,165", "point_near:1.5,0.3", "rectangles_gte:24", "rectangles_lte:100", "tangent_slope_gte:2", "tangent_slope_lte:6", "curve_a_gte:1", "curve_a_lte:3", "integral_error_lte:0.5".
3. labId: "physics-motion" (subject: "science"):
   - initialLabConfig: { "mode": "projectile"|"pendulum"|"waves"|"collisions", speed?, angleDeg?, gravity?, lengthM?, releaseDeg?, freq1?, freq2?, phaseDeg?, restitution?, m1?, m2? }
   - Condition verbs: "mode_is:collisions", "angle_near:45,5", "range_gte:70", "gravity_lte:3", "length_gte:2.5", "period_gte:3.1", "phase_near:180,15", "freq_match", "time_gt:0.5", "restitution_near:0.5,0.05", "restitution_gte:0.9", "restitution_lte:0.5", "collision_dim_is:2d", "kinetic_loss_gte:5", "kinetic_loss_lte:1", "kinetic_energy_conserved", "momentum_conserved", "mass_total_gte:6", "final_speed1_gte:1", "final_speed2_gte:1", "ke_after_gte:5", "elastic_collision", "inelastic_collision".
4. labId: "electronics-circuit" (subject: "science" or "cs"):
   - initialLabConfig: { "mode": "dc"|"logic", voltage?, r1?, r2?, r3?, topology?: "series"|"parallel"|"mixed", switchClosed?, gate?: "AND"|"OR"|"XOR"|"NAND"|"HALF_ADDER", inputA?, inputB? }
   - Condition verbs: "mode_is:logic", "topology_is:parallel", "switch_closed", "led_on", "voltage_gte:9", "voltage_lte:12", "resistance_lte:15", "resistance_gte:10", "current_gte:0.3", "current_lte:2", "current_near:0.5,0.05", "gate_is:XOR", "input_a_is:1", "input_b_is:0", "output_is:1", "sum_is:1", "carry_is:1", "truth_table_complete", "truth_table_rows_gte:4".
5. labId: "stats-data" (subject: "math"):
   - initialLabConfig: { "mode": "normal"|"regression", mu?, sigma?, z?, points?: [{x,y}] }
   - Condition verbs: "mode_is:regression", "mu_near:0,0.2", "mu_gte:2", "mu_lte:-1", "sigma_gte:2", "sigma_lte:0.8", "sigma_near:1,0.1", "z_gte:1", "z_lte:-1", "z_near:1.96,0.1", "left_tail_lte:0.1", "left_tail_gte:0.5", "right_tail_lte:0.1", "right_tail_gte:0.5", "between_gte:0.68", "point_count_gte:6", "point_count_lte:5", "r2_gte:0.9", "r2_lte:0.5", "slope_gte:1", "slope_lte:0", "intercept_near:1,0.5", "correlation_gte:0.8", "correlation_lte:0", "has_outlier".
6. labId: "music-theory" (subject: "general" or "math" or "cs"):
   - initialLabConfig: { "selectedNote": "C4", "selectedKey": "C" }
   - Note: to make conditions like "interval_semitones:7" or "triad_quality:major" satisfiable, state the target in the assessment prompt so the learner plays that interval/triad (e.g., play a perfect fifth from C4). Good mastery conditions: "note_is:D4", "key_is:G", "note_octave_gte:5", "note_octave_lte:4", "triad_quality:major|minor", "triad_root_is:C", "interval_semitones:7", "interval_near:7,1", "progression_length_gte:4", "progression_length_lte:3", "progression_contains_degree:5", "progression_key_is:C", "has_notes".
7. labId: "economics-sim" (subject: "general" or "cs" or "math"):
   - initialLabConfig: { "mode": "supply-demand"|"game-theory", demandShift?, supplyShift?, rowConfessColConfess? ... colSilentColSilent? }
   - Condition verbs: "mode_is:game-theory", "demand_shift_gte:2", "demand_shift_lte:-1", "supply_shift_gte:2", "supply_shift_lte:-1", "price_gte:25", "price_lte:15", "quantity_gte:60", "quantity_lte:40", "consumer_surplus_gte:50", "producer_surplus_gte:50", "total_surplus_gte:100", "nash_count_gte:1", "nash_count_is:2", "nash_cell_is:1,1", "row_best_response_is:0,1", "col_best_response_is:0,1", "row_defect_strictly_dominant", "col_defect_strictly_dominant".
8. labId: "general-ink" (any open-ended reading, history, biology, or conceptual subject):
   - initialLabConfig: { "reflection": "" }
   - Condition verbs: "reflection_written", "reflection_gte:40", "annotations_gte:1".

Rules:
- Use a unique kebab-case slug and dot-separated id (e.g. "custom.py.swap" / "custom-py-swap").
- ageRange must have exactly 2 numbers, e.g. [13, 99].
- Include 2 concise evidence bullets, 2 realistic misconceptions, and 1-2 quickChecks whose expectedCondition is achievable by interacting with the lab.
- Include a "conceptualCheck" multiple-choice question (with 3-4 options) that tests understanding rather than slider copying.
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
