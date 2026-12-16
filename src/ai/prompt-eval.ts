import {
  BeatTimelineSchema,
  type BeatTimeline,
  type InkAction,
} from "../engine/beat-schema.ts";
import { TopicSchema, type LabId, type Topic } from "../curriculum/schema.ts";
import { validateConditionForLab } from "../labs/condition-catalog.ts";
import type { LabStateSnapshot } from "../labs/registry.ts";

/**
 * Prompt-quality gates for InkLab's AI generators.
 *
 * The deterministic evaluators below are zero-cost and always run in tests:
 * - schema validation for every generated timeline/topic
 * - every drawn primitive fits inside the safe canvas [40..960, 40..560]
 * - every highlight/strike_through targets an earlier draw_* element id
 * - every assessment condition uses verbs supported by the target lab
 *
 * Live model calls are strictly opt-in (RUN_LIVE_PROMPT_EVALS=1 + GEMINI_API_KEY)
 * and never run from the default `npm test` path.
 */

export const SAFE_CANVAS_BOUNDS = {
  minX: 40,
  maxX: 960,
  minY: 40,
  maxY: 560,
} as const;

export type PromptEvalIssueCode =
  | "schema"
  | "bounds"
  | "target"
  | "condition"
  | "conceptual_check"
  | "prerequisite"
  | "privacy";

export interface PromptEvalIssue {
  path: string;
  code: PromptEvalIssueCode;
  message: string;
}

export interface PromptEvalResult {
  ok: boolean;
  issues: PromptEvalIssue[];
}

function resultWith(issues: PromptEvalIssue[]): PromptEvalResult {
  return { ok: issues.length === 0, issues };
}

function pointIssue(
  x: number,
  y: number,
): { ok: false; message: string } | { ok: true } {
  if (x < SAFE_CANVAS_BOUNDS.minX || x > SAFE_CANVAS_BOUNDS.maxX) {
    return {
      ok: false,
      message: `x=${x} is outside the safe horizontal range [${SAFE_CANVAS_BOUNDS.minX}..${SAFE_CANVAS_BOUNDS.maxX}]`,
    };
  }
  if (y < SAFE_CANVAS_BOUNDS.minY || y > SAFE_CANVAS_BOUNDS.maxY) {
    return {
      ok: false,
      message: `y=${y} is outside the safe vertical range [${SAFE_CANVAS_BOUNDS.minY}..${SAFE_CANVAS_BOUNDS.maxY}]`,
    };
  }
  return { ok: true };
}

function rectIssue(
  x: number,
  y: number,
  w: number,
  h: number,
): { ok: false; message: string } | { ok: true } {
  const min = pointIssue(x, y);
  if (!min.ok) return min;
  if (x + w > SAFE_CANVAS_BOUNDS.maxX) {
    return {
      ok: false,
      message: `right edge x+w=${x + w} exceeds ${SAFE_CANVAS_BOUNDS.maxX}`,
    };
  }
  if (y + h > SAFE_CANVAS_BOUNDS.maxY) {
    return {
      ok: false,
      message: `bottom edge y+h=${y + h} exceeds ${SAFE_CANVAS_BOUNDS.maxY}`,
    };
  }
  return { ok: true };
}

function checkActionGeometry(
  action: InkAction,
  path: string,
): PromptEvalIssue[] {
  const issues: PromptEvalIssue[] = [];
  const add = (message: string) =>
    issues.push({
      path,
      code: "bounds",
      message: `${action.tool}${"id" in action && action.id ? ` "${action.id}"` : ""} ${message}. Keep every drawn shape inside x:[${SAFE_CANVAS_BOUNDS.minX}..${SAFE_CANVAS_BOUNDS.maxX}], y:[${SAFE_CANVAS_BOUNDS.minY}..${SAFE_CANVAS_BOUNDS.maxY}].`,
    });

  switch (action.tool) {
    case "background_image": {
      issues.push({
        path,
        code: "privacy",
        message:
          "background_image is learner-owned and must never be emitted by the AI; annotate over the existing backdrop instead.",
      });
      break;
    }
    case "draw_box": {
      const check = rectIssue(action.x, action.y, action.w, action.h);
      if (!check.ok) add(check.message);
      break;
    }
    case "draw_arrow": {
      for (const [label, pair] of [
        ["from", action.from],
        ["to", action.to],
      ] as const) {
        const check = pointIssue(pair[0], pair[1]);
        if (!check.ok) add(`${label}=[${pair[0]}, ${pair[1]}] ${check.message}`);
      }
      break;
    }
    case "draw_text": {
      const check = pointIssue(action.x, action.y);
      if (!check.ok) add(check.message);
      break;
    }
    case "draw_circle": {
      const check = rectIssue(
        action.cx - action.radius,
        action.cy - action.radius,
        action.radius * 2,
        action.radius * 2,
      );
      if (!check.ok) add(`circle bounds invalid: ${check.message}`);
      break;
    }
    case "draw_ellipse": {
      const check = rectIssue(
        action.cx - action.rx,
        action.cy - action.ry,
        action.rx * 2,
        action.ry * 2,
      );
      if (!check.ok) add(`ellipse bounds invalid: ${check.message}`);
      break;
    }
    case "draw_curve": {
      const bad = action.points.findIndex(([x, y]) => !pointIssue(x, y).ok);
      if (bad >= 0) {
        const [x, y] = action.points[bad];
        add(`point[${bad}]=[${x}, ${y}] is outside the safe canvas`);
      }
      break;
    }
    default:
      // highlight, strike_through, clear_canvas carry no independent geometry.
      break;
  }
  return issues;
}

/**
 * Deterministic evaluation of a generated explain timeline. Returns structured
 * issues with exact beat/action paths so prompt or model regressions are
 * actionable (for example in `npm run eval:prompts` output).
 */
export function evaluateExplainTimeline(raw: unknown): PromptEvalResult {
  const parsed = BeatTimelineSchema.safeParse(raw);
  if (!parsed.success) {
    return resultWith(
      parsed.error.issues.map((issue) => {
        // BeatTimelineSchema's target-refinement reports at path "beats" with the
        // exact action location embedded in the message. Surface those as
        // precise `target` diagnostics so prompt eval output points at the
        // offending highlight/strike_through action directly.
        const targetMatch =
          issue.path.length === 1 && issue.path[0] === "beats"
            ? /^(beats\[\d+\]\.inkActions\[\d+\]) \((highlight|strike_through)\) references unknown or future targetId/.exec(
                issue.message,
              )
            : null;
        if (targetMatch) {
          return {
            path: targetMatch[1],
            code: "target" as const,
            message: issue.message,
          };
        }
        return {
          path: issue.path.length > 0 ? issue.path.join(".") : "timeline",
          code: "schema" as const,
          message: issue.message,
        };
      }),
    );
  }

  const timeline: BeatTimeline = parsed.data;
  const issues: PromptEvalIssue[] = [];
  const activeDrawIds = new Set<string>();

  timeline.beats.forEach((beat, beatIdx) => {
    beat.inkActions.forEach((action, actionIdx) => {
      const path = `beats[${beatIdx}].inkActions[${actionIdx}]`;
      issues.push(...checkActionGeometry(action, path));

      if (action.tool === "highlight" || action.tool === "strike_through") {
        if (!activeDrawIds.has(action.targetId)) {
          issues.push({
            path,
            code: "target",
            message: `${action.tool} targetId "${action.targetId}" does not match an earlier draw_* element id. Emit the draw element in the same or an earlier beat before referencing it.`,
          });
        }
        return;
      }
      if (action.tool === "clear_canvas") {
        activeDrawIds.clear();
        return;
      }
      if (action.tool.startsWith("draw_") && "id" in action) {
        activeDrawIds.add(action.id);
      }
    });
  });

  return resultWith(issues);
}

function conditionIssues(labId: LabId, path: string, condition: string): PromptEvalIssue[] {
  const validation = validateConditionForLab(labId, condition);
  if (validation.valid) return [];
  const details = [
    ...validation.unknownVerbs.map((verb) => `unknown verb "${verb}"`),
    ...validation.malformedAtoms.map((atom) => `malformed atom "${atom}"`),
  ];
  return [
    {
      path,
      code: "condition",
      message: `Condition "${condition}" is not supported for lab "${labId}"${details.length > 0 ? ` (${details.join("; ")})` : ""}. Use only the condition verbs documented for that lab.`,
    },
  ];
}

function validateTopicPayload(topic: Topic): PromptEvalIssue[] {
  const issues: PromptEvalIssue[] = [];
  issues.push(...conditionIssues(topic.labId, "topic.assessmentCondition", topic.assessmentCondition));
  (topic.quickChecks ?? []).forEach((check, index) => {
    issues.push(
      ...conditionIssues(
        topic.labId,
        `topic.quickChecks[${index}].expectedCondition`,
        check.expectedCondition,
      ),
    );
  });

  if (topic.conceptualCheck?.type === "multiple-choice") {
    const check = topic.conceptualCheck;
    if (check.correctIndex >= check.options.length) {
      issues.push({
        path: "topic.conceptualCheck.correctIndex",
        code: "conceptual_check",
        message: `correctIndex ${check.correctIndex} is out of range for ${check.options.length} options.`,
      });
    }
  }
  if (topic.predictionCheck && topic.predictionCheck.correctIndex >= topic.predictionCheck.options.length) {
    issues.push({
      path: "topic.predictionCheck.correctIndex",
      code: "conceptual_check",
      message: `correctIndex ${topic.predictionCheck.correctIndex} is out of range for ${topic.predictionCheck.options.length} options.`,
    });
  }
  return issues;
}

/**
 * Deterministic evaluation of a generated custom-topic bundle
 * ({ topic, prerequisiteEdge? }). Checks TopicSchema, target-lab condition
 * support, answer-index bounds, and prerequisite identity consistency.
 */
export function evaluateGeneratedTopic(raw: unknown): PromptEvalResult {
  const record =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : null;
  if (!record || !("topic" in record)) {
    return resultWith([
      {
        path: "topic",
        code: "schema",
        message: "Expected an object with a topic field.",
      },
    ]);
  }

  const parsedTopic = TopicSchema.safeParse(record.topic);
  if (!parsedTopic.success) {
    return resultWith(
      parsedTopic.error.issues.map((issue) => ({
        path: `topic.${issue.path.join(".")}`,
        code: "schema" as const,
        message: issue.message,
      })),
    );
  }

  const issues = validateTopicPayload(parsedTopic.data);
  const edge = record.prerequisiteEdge;
  if (edge && typeof edge === "object" && !Array.isArray(edge)) {
    const edgeRecord = edge as Record<string, unknown>;
    if (edgeRecord.topicId !== parsedTopic.data.id) {
      issues.push({
        path: "prerequisiteEdge.topicId",
        code: "prerequisite",
        message: `prerequisiteEdge.topicId must equal topic.id ("${parsedTopic.data.id}").`,
      });
    }
  }
  return resultWith(issues);
}

export function formatPromptEvalFailure(params: {
  id: string;
  prompt: string;
  raw: unknown;
  issues: PromptEvalIssue[];
}): string {
  let rawPreview = "";
  try {
    rawPreview = JSON.stringify(params.raw).slice(0, 1200);
  } catch {
    rawPreview = String(params.raw).slice(0, 1200);
  }
  return [
    `Prompt eval failed: ${params.id}`,
    `Prompt: ${params.prompt}`,
    ...params.issues.map((issue) => `- [${issue.code}] ${issue.path}: ${issue.message}`),
    `Response preview: ${rawPreview}`,
  ].join("\n");
}

export interface LivePromptEvalCase {
  id: string;
  kind: "explain" | "topic";
  prompt: string;
  /** explain only */
  topic?: Topic;
  question?: string;
  labSnapshot?: LabStateSnapshot;
  /** topic only */
  preferredLabId?: LabId;
  existingTopicIds?: string[];
}

export interface LivePromptEvalFailure {
  id: string;
  prompt: string;
  issues: PromptEvalIssue[];
  rawPreview: string;
  diagnostic: string;
}

export interface LivePromptEvalReport {
  attempted: number;
  passed: number;
  failures: LivePromptEvalFailure[];
  skippedReason?: string;
}

/**
 * Live model evals are opt-in so the default test run is deterministic, free,
 * and never flaky due to missing keys or model latency.
 */
export function isLivePromptEvalEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.RUN_LIVE_PROMPT_EVALS === "1" && Boolean(env.GEMINI_API_KEY);
}

/**
 * Runs the real generators against provided cases and reports failing
 * prompt/response pairs with diagnostics. Returns a skipped report unless
 * explicitly enabled; callers decide whether to exit non-zero on failures.
 */
export async function runLivePromptEvals(
  cases: LivePromptEvalCase[],
  options: { force?: boolean; env?: Record<string, string | undefined> } = {},
): Promise<LivePromptEvalReport> {
  const env = options.env ?? process.env;
  if (!options.force && !isLivePromptEvalEnabled(env)) {
    return {
      attempted: 0,
      passed: 0,
      failures: [],
      skippedReason:
        "Live prompt evals are opt-in. Set RUN_LIVE_PROMPT_EVALS=1 and GEMINI_API_KEY to run them.",
    };
  }

  const failures: LivePromptEvalFailure[] = [];
  let attempted = 0;
  let passed = 0;

  for (const evalCase of cases) {
    attempted += 1;
    try {
      if (evalCase.kind === "explain") {
        const { generateExplainBeats } = await import("./prompts/explain-beats.ts");
        if (!evalCase.topic || !evalCase.question || !evalCase.labSnapshot) {
          throw new Error("explain eval case requires topic, question, and labSnapshot");
        }
        const generated = await generateExplainBeats({
          topic: evalCase.topic,
          question: evalCase.question,
          labSnapshot: evalCase.labSnapshot,
        });
        const evaluation = evaluateExplainTimeline(generated.timeline);
        if (evaluation.ok) {
          passed += 1;
        } else {
          failures.push({
            id: evalCase.id,
            prompt: evalCase.prompt,
            issues: evaluation.issues,
            rawPreview: JSON.stringify(generated.timeline).slice(0, 1200),
            diagnostic: formatPromptEvalFailure({
              id: evalCase.id,
              prompt: evalCase.prompt,
              raw: generated.timeline,
              issues: evaluation.issues,
            }),
          });
        }
      } else {
        const { generateCustomTopic } = await import("./prompts/generate-topic.ts");
        const generated = await generateCustomTopic({
          prompt: evalCase.prompt,
          preferredLabId: evalCase.preferredLabId,
          existingTopicIds: evalCase.existingTopicIds ?? [],
        });
        const raw = { topic: generated.topic, prerequisiteEdge: generated.prerequisiteEdge };
        const evaluation = evaluateGeneratedTopic(raw);
        if (evaluation.ok) {
          passed += 1;
        } else {
          failures.push({
            id: evalCase.id,
            prompt: evalCase.prompt,
            issues: evaluation.issues,
            rawPreview: JSON.stringify(raw).slice(0, 1200),
            diagnostic: formatPromptEvalFailure({
              id: evalCase.id,
              prompt: evalCase.prompt,
              raw,
              issues: evaluation.issues,
            }),
          });
        }
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      failures.push({
        id: evalCase.id,
        prompt: evalCase.prompt,
        issues: [{ path: "live_call", code: "schema", message }],
        rawPreview: "",
        diagnostic: `Prompt eval failed: ${evalCase.id}\nPrompt: ${evalCase.prompt}\nLive generator error: ${message}`,
      });
    }
  }

  return { attempted, passed, failures };
}
