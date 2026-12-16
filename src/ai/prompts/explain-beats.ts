import type { Topic } from "../../curriculum/schema.ts";
import { BeatTimelineSchema, type BeatTimeline } from "../../engine/beat-schema.ts";
import type { LabStateSnapshot } from "../../labs/registry.ts";
import { LAB_MANIFESTS } from "../../labs/manifests.ts";
import { generateStructuredJson } from "../llm.ts";

const COORD = { type: "number", minimum: 0, maximum: 1000 };
const COORD_Y = { type: "number", minimum: 0, maximum: 600 };

export const BEAT_TIMELINE_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    lessonTitle: { type: "string" },
    beats: {
      type: "array",
      items: {
        type: "object",
        properties: {
          beatId: { type: "string" },
          speech: { type: "string" },
          inkActions: {
            type: "array",
            items: {
              type: "object",
              properties: {
                tool: {
                  type: "string",
                  enum: [
                    "draw_box",
                    "draw_arrow",
                    "draw_text",
                    "draw_circle",
                    "draw_ellipse",
                    "draw_curve",
                    "strike_through",
                    "background_image",
                    "highlight",
                    "clear_canvas",
                  ],
                },
                id: { type: "string" },
                targetId: { type: "string" },
                x: COORD,
                y: COORD_Y,
                w: { type: "number" },
                h: { type: "number" },
                cx: COORD,
                cy: COORD_Y,
                radius: { type: "number" },
                rx: { type: "number" },
                ry: { type: "number" },
                points: {
                  type: "array",
                  items: { type: "array", items: { type: "number" } },
                },
                closed: { type: "boolean" },
                fill: { type: "string" },
                from: { type: "array", items: { type: "number" } },
                to: { type: "array", items: { type: "number" } },
                label: { type: "string" },
                text: { type: "string" },
                size: { type: "string", enum: ["sm", "md", "lg"] },
                color: { type: "string" },
                delayMs: { type: "number" },
                durationMs: { type: "number" },
                wordCue: { type: "string" },
              },
              required: ["tool"],
            },
          },
          labCommand: {
            type: "object",
            properties: {
              action: { type: "string" },
              payload: {
                type: "object",
                properties: {
                  line: { type: "number" },
                  slices: { type: "number" },
                  radius: { type: "number" },
                  slope: { type: "number" },
                  intercept: { type: "number" },
                  angleDeg: { type: "number" },
                  speed: { type: "number" },
                  gravity: { type: "number" },
                  lengthM: { type: "number" },
                  phaseDeg: { type: "number" },
                  releaseDeg: { type: "number" },
                  freq1: { type: "number" },
                  freq2: { type: "number" },
                  mode: { type: "string" },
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
                  demandShift: { type: "number" },
                  supplyShift: { type: "number" },
                  selectedNote: { type: "string" },
                  selectedKey: { type: "string" },
                  intervalSemitones: { type: "number" },
                  triadRoot: { type: "string" },
                  triadQuality: { type: "string" },
                  progressionKey: { type: "string" },
                  degrees: { type: "array", items: { type: "number" } },
                  reflection: { type: "string" },
                  code: { type: "string" },
                  stockMolarity: { type: "number" },
                  stockVolumeMl: { type: "number" },
                  finalVolumeMl: { type: "number" },
                  solutionKind: { type: "string" },
                  phMolarity: { type: "number" },
                  analyteMolarity: { type: "number" },
                  analyteVolumeMl: { type: "number" },
                  titrantMolarity: { type: "number" },
                  titrantVolumeMl: { type: "number" },
                  lensType: { type: "string" },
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
                  order: { type: "string" },
                  parent1: { type: "string" },
                  parent2: { type: "string" },
                  inheritanceMode: { type: "string" },
                  offspringCount: { type: "number" },
                  initialPreset: { type: "string" },
                  gates: { type: "array", items: { type: "object" } },
                  wires: { type: "object" },
                  algorithm: { type: "string" },
                  array: { type: "array", items: { type: "number" } },
                  start: { type: "string" },
                  query: { type: "string" },
                  value: { type: "number" },
                  target: { type: "number" },
                },
              },
            },
            required: ["action", "payload"],
          },
          pauseForLearner: {
            type: "object",
            properties: {
              prompt: { type: "string" },
              expectedCondition: { type: "string" },
            },
            required: ["prompt", "expectedCondition"],
          },
        },
        required: ["beatId", "speech", "inkActions"],
      },
    },
  },
  required: ["lessonTitle", "beats"],
};

const LAB_COMMAND_GUIDE = LAB_MANIFESTS.map((manifest) => `  - ${manifest.commandGuide}`).join("\n");

export const EXPLAIN_SYSTEM_INSTRUCTION = `You are InkLab's visual STEM tutor. Generate a concise 3-to-5 beat BeatTimeline JSON response synchronized with animated ink diagrams on a 1000x600 virtual canvas.

Rules:
- Emit ONLY valid JSON matching the schema.
- Keep each beat's "speech" crisp (1-2 conversational sentences, <= 300 chars).
- Beat 1 should normally include { "tool": "clear_canvas", "delayMs": 0 } followed by clear primitives. Keep every drawn shape inside x:[40..960], y:[40..560] so nothing is clipped off-canvas.
- Give every drawn element a unique "id" (max 100 chars) so later beats can highlight or strike it by "targetId".
- Available tools:
  - draw_box: id, x, y, w, h, label?, color?, delayMs, durationMs.
  - draw_arrow: id, from:[x1,y1], to:[x2,y2], label?, color?, delayMs, durationMs.
  - draw_text: id, x, y, text, size ("sm"|"md"|"lg"), color?, delayMs.
  - draw_circle: id, cx, cy, radius, color?, fill?, label?, delayMs, durationMs (Venn diagrams, orbits, unit circles, tree nodes).
  - draw_ellipse: id, cx, cy, rx, ry, color?, fill?, label?, delayMs, durationMs.
  - draw_curve: id, points:[[x,y],...] (2-40 points), color?, fill?, closed?, label?, delayMs, durationMs (parabolas, waves, arcs).
  - highlight: targetId referencing an EARLIER draw_* id, color?, delayMs, durationMs.
  - strike_through: targetId referencing an EARLIER draw_* id, color?, delayMs, durationMs (cross out a replaced value or misconception).
  - Optionally set "wordCue" on an ink action (one spoken word from that beat's speech) so the ink fires when the word is spoken instead of a guessed delayMs.
  - Never emit background_image: the learner may already have uploaded their own backdrop image that fills the 1000x600 canvas, and your arrows/highlights/circles are drawn directly over it in the same normalized 1000x600 coordinates.
- Omit optional keys entirely when unused. Never emit null for labCommand, pauseForLearner, wordTimings, audioBase64, or audioMimeType.
- Optional "pauseForLearner" with prompt and expectedCondition (only use condition verbs supported by the active lab), and optional "labCommand" to drive the active lab:
${LAB_COMMAND_GUIDE}
- Address known misconceptions directly and ground your explanation in the learner's live lab state. If the learner asks about a specific source line, reference that exact line text and the locals/heap summary provided.`;

export async function generateExplainBeats(params: {
  topic: Topic;
  question: string;
  labSnapshot: LabStateSnapshot;
  imageAttached?: boolean;
}): Promise<{ timeline: BeatTimeline; inputChars: number; outputChars: number }> {
  const userPrompt = `Topic: ${params.topic.title} (${params.topic.subject}, labId=${params.topic.labId})
Description: ${params.topic.description}
Mastery Evidence: ${params.topic.evidence.join(" | ")}
Known Misconceptions: ${params.topic.misconceptions.join(" | ")}
Live Lab State: ${params.labSnapshot.summaryText}
Structured Lab Snapshot: ${JSON.stringify(params.labSnapshot.structuredState).slice(0, 1600)}
Learner Image Backdrop Attached: ${params.imageAttached ? "yes - annotate over the existing learner-uploaded image in normalized 1000x600 coordinates; do not emit background_image" : "no"}

Learner Question: "${params.question}"`;

  const result = await generateStructuredJson({
    systemInstruction: EXPLAIN_SYSTEM_INSTRUCTION,
    userPrompt,
    jsonSchema: BEAT_TIMELINE_JSON_SCHEMA,
    zodSchema: BeatTimelineSchema,
  });

  return {
    timeline: result.data,
    inputChars: result.inputChars,
    outputChars: result.outputChars,
  };
}
