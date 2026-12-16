import { z } from "zod";

const Coord = (max: number) => z.number().min(0).max(max);
const XY = z.tuple([Coord(1000), Coord(600)]);
const Timing = {
  delayMs: z.number().min(0).default(0),
  durationMs: z.number().min(50).default(500),
  wordCue: z.string().min(1).max(60).optional(),
};

export const InkActionSchema = z.discriminatedUnion("tool", [
  z.object({
    tool: z.literal("draw_box"),
    id: z.string().min(1).max(100),
    x: Coord(1000),
    y: Coord(600),
    w: z.number().min(10).max(1000),
    h: z.number().min(10).max(600),
    label: z.string().max(160).optional(),
    color: z.string().max(40).default("#1e293b"),
    ...Timing,
  }),
  z.object({
    tool: z.literal("draw_arrow"),
    id: z.string().min(1).max(100),
    from: XY,
    to: XY,
    label: z.string().max(160).optional(),
    color: z.string().max(40).default("#0284c7"),
    ...Timing,
  }),
  z.object({
    tool: z.literal("draw_text"),
    id: z.string().min(1).max(100),
    x: Coord(1000),
    y: Coord(600),
    text: z.string().min(1).max(300),
    size: z.enum(["sm", "md", "lg"]).default("md"),
    color: z.string().max(40).optional(),
    delayMs: Timing.delayMs,
    wordCue: Timing.wordCue,
  }),
  z.object({
    tool: z.literal("draw_circle"),
    id: z.string().min(1).max(100),
    cx: Coord(1000),
    cy: Coord(600),
    radius: z.number().min(2).max(600),
    color: z.string().max(40).default("#1e293b"),
    fill: z.string().max(40).optional(),
    label: z.string().max(160).optional(),
    ...Timing,
  }),
  z.object({
    tool: z.literal("draw_ellipse"),
    id: z.string().min(1).max(100),
    cx: Coord(1000),
    cy: Coord(600),
    rx: z.number().min(2).max(600),
    ry: z.number().min(2).max(600),
    color: z.string().max(40).default("#1e293b"),
    fill: z.string().max(40).optional(),
    label: z.string().max(160).optional(),
    ...Timing,
  }),
  z.object({
    tool: z.literal("draw_curve"),
    id: z.string().min(1).max(100),
    points: z.array(XY).min(2).max(40),
    color: z.string().max(40).default("#7c3aed"),
    fill: z.string().max(40).optional(),
    closed: z.boolean().optional(),
    label: z.string().max(160).optional(),
    ...Timing,
  }),
  z.object({
    tool: z.literal("highlight"),
    targetId: z.string().min(1).max(100),
    color: z.string().max(40).default("#f59e0b"),
    delayMs: Timing.delayMs,
    durationMs: Timing.durationMs,
    wordCue: Timing.wordCue,
  }),
  z.object({
    tool: z.literal("strike_through"),
    targetId: z.string().min(1).max(100),
    color: z.string().max(40).default("#dc2626"),
    delayMs: Timing.delayMs,
    durationMs: Timing.durationMs,
    wordCue: Timing.wordCue,
  }),
  z.object({
    tool: z.literal("background_image"),
    id: z.string().min(1).max(100),
    /** Learner-owned image data URL; bounded below the Firestore document limit. */
    imageDataUrl: z
      .string()
      .max(900_000)
      .regex(/^data:image\/(png|jpe?g|webp|gif);base64,/i, "Only learner image data URLs are supported"),
    x: Coord(1000).default(0),
    y: Coord(600).default(0),
    w: z.number().min(10).max(1000).default(1000),
    h: z.number().min(10).max(600).default(600),
    opacity: z.number().min(0).max(1).default(1),
    label: z.string().max(160).optional(),
    delayMs: Timing.delayMs,
    wordCue: Timing.wordCue,
  }),
  z.object({
    tool: z.literal("clear_canvas"),
    delayMs: Timing.delayMs,
  }),
]);

export const WordTimingSchema = z.object({
  word: z.string().min(1).max(60),
  startMs: z.number().min(0),
  endMs: z.number().min(0),
});

export const BeatSchema = z.object({
  beatId: z.string().min(1).max(80),
  speech: z.string().min(1).max(400),
  inkActions: z.array(InkActionSchema).max(10),
  labCommand: z
    .object({
      action: z.string().min(1).max(80),
      payload: z.record(z.string(), z.unknown()),
    })
    .optional(),
  pauseForLearner: z
    .object({
      prompt: z.string().max(300),
      expectedCondition: z.string().max(200),
    })
    .optional(),
  audioBase64: z.string().optional(),
  audioMimeType: z.string().max(60).optional(),
  durationMs: z.number().min(0).optional(),
  wordTimings: z.array(WordTimingSchema).max(80).optional(),
});

/**
 * Validates that highlight and strike_through actions only target an earlier
 * visible draw element in the same beat or a previous beat.
 */
export function validateInkTargets(beats: ReadonlyArray<{ inkActions: ReadonlyArray<InkAction> }>): string[] {
  const errors: string[] = [];
  const active = new Set<string>();
  beats.forEach((beat, beatIdx) => {
    beat.inkActions.forEach((action, actionIdx) => {
      if (action.tool === "highlight" || action.tool === "strike_through") {
        if (!active.has(action.targetId)) {
          errors.push(
            `beats[${beatIdx}].inkActions[${actionIdx}] (${action.tool}) references unknown or future targetId "${action.targetId}"`,
          );
        }
      } else if (action.tool === "clear_canvas") {
        active.clear();
      } else if ("id" in action && typeof action.id === "string") {
        active.add(action.id);
      }
    });
  });
  return errors;
}

/** Bump when the BeatTimeline/Beat/InkAction shape changes to invalidate caches. */
export const BEAT_SCHEMA_VERSION = "beat-schema-v2";

export const BeatTimelineSchema = z
  .object({
    lessonTitle: z.string().max(200),
    beats: z.array(BeatSchema).min(1).max(8),
  })
  .superRefine((timeline, ctx) => {
    const errors = validateInkTargets(timeline.beats);
    for (const message of errors) {
      ctx.addIssue({ code: "custom", message, path: ["beats"] });
    }
  });

export const HintResponseSchema = z.object({
  hint: z.string().max(420),
  misconceptionAddressed: z.string().optional(),
  suggestedAction: z.string().optional(),
  inkCue: InkActionSchema.optional(),
});

export type InkAction = z.infer<typeof InkActionSchema>;
export type Beat = z.infer<typeof BeatSchema>;
export type BeatTimeline = z.infer<typeof BeatTimelineSchema>;
export type HintResponse = z.infer<typeof HintResponseSchema>;
export type WordTiming = z.infer<typeof WordTimingSchema>;
