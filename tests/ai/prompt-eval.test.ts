import { describe, it, expect } from "vitest";
import {
  SAFE_CANVAS_BOUNDS,
  evaluateExplainTimeline,
  evaluateGeneratedTopic,
  formatPromptEvalFailure,
  isLivePromptEvalEnabled,
  runLivePromptEvals,
} from "../../src/ai/prompt-eval.ts";
import { BEAT_TIMELINE_JSON_SCHEMA } from "../../src/ai/prompts/explain-beats.ts";
import { SEED_TOPICS } from "../../src/curriculum/seed/topics.ts";
import type { Topic } from "../../src/curriculum/schema.ts";

function issueCodes(result: ReturnType<typeof evaluateExplainTimeline>): string[] {
  return result.issues.map((issue) => issue.code);
}

function validTimeline() {
  return {
    lessonTitle: "Boxes and arrows",
    beats: [
      {
        beatId: "b1",
        speech: "First draw a box.",
        inkActions: [
          { tool: "draw_box", id: "box-1", x: 120, y: 120, w: 240, h: 100, label: "score" },
          { tool: "draw_arrow", id: "arrow-1", from: [380, 170], to: [640, 170], label: "rebind" },
        ],
      },
      {
        beatId: "b2",
        speech: "Then highlight it.",
        inkActions: [{ tool: "highlight", targetId: "box-1", color: "#fde047" }],
      },
    ],
  };
}

function freshTopic(overrides: Partial<Topic> = {}): Topic {
  const copy = structuredClone(SEED_TOPICS[0]) as Topic;
  return { ...copy, ...overrides };
}

describe("Deterministic explain-timeline checks", () => {
  it("exposes a documented safe canvas inset", () => {
    expect(SAFE_CANVAS_BOUNDS).toEqual({ minX: 40, maxX: 960, minY: 40, maxY: 560 });
  });

  it("passes a schema-valid timeline whose primitives stay in safe bounds with valid targets", () => {
    const result = evaluateExplainTimeline(validTimeline());
    expect(result.ok).toBe(true);
    expect(result.issues).toEqual([]);
  });

  it("flags schema violations with actionable paths", () => {
    const empty = evaluateExplainTimeline(null);
    expect(empty.ok).toBe(false);
    expect(empty.issues.length).toBeGreaterThan(0);
    expect(empty.issues.every((issue) => issue.code === "schema")).toBe(true);

    const badBeats = evaluateExplainTimeline({ lessonTitle: "Empty", beats: [] });
    expect(badBeats.ok).toBe(false);
    expect(badBeats.issues.some((issue) => issue.path.includes("beats"))).toBe(true);
  });

  it("flags every primitive that would draw outside [40..960, 40..560]", () => {
    const cases: Array<{ action: Record<string, unknown>; label: string }> = [
      { label: "box-right", action: { tool: "draw_box", id: "b", x: 900, y: 100, w: 100, h: 100 } },
      { label: "box-left", action: { tool: "draw_box", id: "b", x: 10, y: 100, w: 100, h: 100 } },
      { label: "box-bottom", action: { tool: "draw_box", id: "b", x: 100, y: 520, w: 100, h: 100 } },
      { label: "text", action: { tool: "draw_text", id: "t", x: 500, y: 590, text: "low" } },
      { label: "arrow-from", action: { tool: "draw_arrow", id: "a", from: [20, 200], to: [500, 200] } },
      { label: "arrow-to", action: { tool: "draw_arrow", id: "a", from: [200, 200], to: [990, 200] } },
      { label: "circle", action: { tool: "draw_circle", id: "c", cx: 80, cy: 200, radius: 60 } },
      { label: "ellipse", action: { tool: "draw_ellipse", id: "e", cx: 500, cy: 100, rx: 100, ry: 90 } },
      {
        label: "curve",
        action: { tool: "draw_curve", id: "cv", points: [[100, 100], [200, 100], [970, 100]] },
      },
    ];
    for (const { label, action } of cases) {
      const timeline = {
        lessonTitle: label,
        beats: [{ beatId: "b1", speech: "Draw it.", inkActions: [action] }],
      };
      const result = evaluateExplainTimeline(timeline);
      expect(result.ok, `${label} should fail`).toBe(false);
      expect(issueCodes(result), label).toContain("bounds");
    }
  });

  it("rejects highlight and strike_through targets that do not name an earlier draw element", () => {
    const missing = evaluateExplainTimeline({
      lessonTitle: "Bad target",
      beats: [{ beatId: "b1", speech: "Highlight nothing.", inkActions: [{ tool: "highlight", targetId: "ghost" }] }],
    });
    expect(missing.ok).toBe(false);
    expect(missing.issues).toEqual([
      expect.objectContaining({
        path: "beats[0].inkActions[0]",
        code: "target",
        message: expect.stringContaining('"ghost"'),
      }),
    ]);

    const strike = evaluateExplainTimeline({
      lessonTitle: "Bad strike",
      beats: [
        { beatId: "b1", speech: "Draw.", inkActions: [{ tool: "draw_box", id: "box-1", x: 100, y: 100, w: 100, h: 100 }] },
        { beatId: "b2", speech: "Strike.", inkActions: [{ tool: "strike_through", targetId: "box-1" }] },
      ],
    });
    expect(strike.ok).toBe(true);

    const futureTarget = evaluateExplainTimeline({
      lessonTitle: "Future target",
      beats: [
        { beatId: "b1", speech: "Draw.", inkActions: [{ tool: "draw_box", id: "later", x: 100, y: 100, w: 100, h: 100 }] },
        { beatId: "b2", speech: "Highlight.", inkActions: [{ tool: "highlight", targetId: "later" }] },
        { beatId: "b3", speech: "Clear.", inkActions: [{ tool: "clear_canvas" }] },
        { beatId: "b4", speech: "Highlight cleared.", inkActions: [{ tool: "highlight", targetId: "later" }] },
      ],
    });
    expect(futureTarget.ok).toBe(false);
    expect(futureTarget.issues).toHaveLength(1);
    expect(futureTarget.issues[0]).toMatchObject({
      path: "beats[3].inkActions[0]",
      code: "target",
    });
  });

  it("rejects AI-emitted background_image as a privacy violation", () => {
    const result = evaluateExplainTimeline({
      lessonTitle: "Image leak",
      beats: [
        {
          beatId: "b1",
          speech: "Insert image.",
          inkActions: [
            {
              tool: "background_image",
              id: "img-1",
              imageDataUrl: "data:image/png;base64,AAAA",
            },
          ],
        },
      ],
    });
    expect(result.ok).toBe(false);
    expect(result.issues).toEqual([
      expect.objectContaining({
        path: "beats[0].inkActions[0]",
        code: "privacy",
        message: expect.stringContaining("background_image"),
      }),
    ]);
  });

  it("keeps the explain prompt JSON schema aligned with the new primitives", () => {
    const serialized = JSON.stringify(BEAT_TIMELINE_JSON_SCHEMA);
    for (const tool of [
      "draw_box",
      "draw_arrow",
      "draw_text",
      "draw_circle",
      "draw_ellipse",
      "draw_curve",
      "strike_through",
      "background_image",
      "clear_canvas",
    ]) {
      expect(serialized).toContain(`"${tool}"`);
    }
  });
});

describe("Deterministic generated-topic checks", () => {
  it("accepts a valid topic + matching prerequisite edge", () => {
    const topic = freshTopic();
    const result = evaluateGeneratedTopic({
      topic,
      prerequisiteEdge: {
        topicId: topic.id,
        prerequisiteId: "py.vars.assignment",
        strength: "hard",
        reason: "Builds on bindings.",
      },
    });
    expect(result).toEqual({ ok: true, issues: [] });
  });

  it("flags schema errors, mismatched prerequisite edges, and wrong-lab condition verbs", () => {
    const missingTopic = evaluateGeneratedTopic({});
    expect(missingTopic.ok).toBe(false);
    expect(missingTopic.issues[0]).toMatchObject({ path: "topic", code: "schema" });

    const mismatched = evaluateGeneratedTopic({
      topic: freshTopic(),
      prerequisiteEdge: { topicId: "someone.else" },
    });
    expect(mismatched.ok).toBe(false);
    expect(mismatched.issues).toEqual([
      expect.objectContaining({
        path: "prerequisiteEdge.topicId",
        code: "prerequisite",
      }),
    ]);

    const wrongLab = evaluateGeneratedTopic({
      topic: freshTopic({
        labId: "python-trace",
        assessmentCondition: "slices_gte:32",
        quickChecks: [
          {
            id: "bad-check",
            prompt: "Do the wrong lab thing",
            expectedCondition: "mode_is:dc",
            hint: "Hint",
          },
        ],
      }),
    });
    expect(wrongLab.ok).toBe(false);
    const conditionIssues = wrongLab.issues.filter((issue) => issue.code === "condition");
    expect(conditionIssues.map((issue) => issue.path)).toEqual([
      "topic.assessmentCondition",
      "topic.quickChecks[0].expectedCondition",
    ]);
    expect(conditionIssues[0].message).toContain('lab "python-trace"');
    expect(conditionIssues[0].message).toContain("unknown verb");
  });

  it("accepts static eval cases for every new and backfilled lab topic", () => {
    const ids = [
      "chem.solutions.dilution",
      "chem.acids.strong_ph",
      "chem.acids.titration",
      "phys.optics.thin_lens",
      "phys.optics.magnifier",
      "math.prob.bayes_rare",
      "math.prob.simulation_convergence",
      "elec.dc.ohm_law",
      "stats.normal.empirical_tail",
      "music.intervals.perfect_fifth",
      "econ.markets.supply_demand",
      "math.linalg.shear",
      "math.linalg.eigenvalues",
      "bio.genetics.punnett_monohybrid",
      "bio.genetics.pedigree_recessive",
    ];
    for (const id of ids) {
      const topic = SEED_TOPICS.find((item) => item.id === id);
      expect(topic, id).toBeDefined();
      expect(evaluateGeneratedTopic({ topic }), id).toEqual({ ok: true, issues: [] });
    }
  });

  it("flags wrong-lab condition verbs on the new labs", () => {
    const chemistry = SEED_TOPICS.find((item) => item.id === "chem.solutions.dilution");
    expect(chemistry).toBeDefined();
    const result = evaluateGeneratedTopic({
      topic: {
        ...(structuredClone(chemistry) as Topic),
        assessmentCondition: "z_near:1.96,0.05",
      },
    });
    expect(result.ok).toBe(false);
    expect(result.issues).toEqual([
      expect.objectContaining({
        path: "topic.assessmentCondition",
        code: "condition",
        message: expect.stringContaining('lab "chemistry-bench"'),
      }),
    ]);
  });

  it("flags out-of-range conceptual and prediction correctIndex values", () => {
    const topic = freshTopic({
      conceptualCheck: {
        type: "multiple-choice",
        question: "Pick one",
        options: ["A", "B"],
        correctIndex: 4,
      },
      predictionCheck: {
        question: "Predict",
        options: ["A", "B"],
        correctIndex: 3,
      },
    });
    const result = evaluateGeneratedTopic({ topic });
    expect(result.ok).toBe(false);
    expect(result.issues.map((issue) => issue.path)).toEqual(
      expect.arrayContaining(["topic.conceptualCheck.correctIndex", "topic.predictionCheck.correctIndex"]),
    );
    expect(result.issues.every((issue) => issue.code === "conceptual_check")).toBe(true);
  });
});

describe("Prompt-eval failure diagnostics and live gating", () => {
  it("formats failing prompt/response pairs with issue codes, paths, and previews", () => {
    const diagnostic = formatPromptEvalFailure({
      id: "explain-offscreen",
      prompt: "Explain Newton's third law with a sketch.",
      raw: { timeline: "x".repeat(2000) },
      issues: [{ path: "beats[0].inkActions[0]", code: "bounds", message: "right edge exceeds 960" }],
    });
    expect(diagnostic).toContain("Prompt eval failed: explain-offscreen");
    expect(diagnostic).toContain("Prompt: Explain Newton's third law with a sketch.");
    expect(diagnostic).toContain("- [bounds] beats[0].inkActions[0]: right edge exceeds 960");
    expect(diagnostic).toContain("Response preview: ");
    expect(diagnostic.length).toBeLessThan(2000);

    const circular: Record<string, unknown> = {};
    circular.self = circular;
    expect(() =>
      formatPromptEvalFailure({
        id: "circular",
        prompt: "p",
        raw: circular,
        issues: [{ path: "x", code: "schema", message: "m" }],
      }),
    ).not.toThrow();
  });

  it("skips live model evals unless explicitly opted in with an API key", async () => {
    expect(isLivePromptEvalEnabled({})).toBe(false);
    expect(isLivePromptEvalEnabled({ GEMINI_API_KEY: "test-key" })).toBe(false);
    expect(isLivePromptEvalEnabled({ RUN_LIVE_PROMPT_EVALS: "1" })).toBe(false);
    expect(isLivePromptEvalEnabled({ RUN_LIVE_PROMPT_EVALS: "true", GEMINI_API_KEY: "k" })).toBe(false);
    expect(isLivePromptEvalEnabled({ RUN_LIVE_PROMPT_EVALS: "1", GEMINI_API_KEY: "k" })).toBe(true);

    const cases = [
      {
        id: "skipped-explain",
        kind: "explain" as const,
        prompt: "Explain aliasing.",
        topic: freshTopic(),
        question: "Why?",
        labSnapshot: { labId: "python-trace" as const, summaryText: "s", structuredState: {} },
      },
    ];
    const report = await runLivePromptEvals(cases, { env: {} });
    expect(report).toMatchObject({ attempted: 0, passed: 0, failures: [] });
    expect(report.skippedReason).toContain("opt-in");
    expect(report.skippedReason).toContain("RUN_LIVE_PROMPT_EVALS=1");
  });

  it("reports live-call errors with the failing prompt id as actionable diagnostics", async () => {
    const report = await runLivePromptEvals(
      [{ id: "broken-explain-case", kind: "explain", prompt: "Missing inputs" }],
      { force: true },
    );
    expect(report.attempted).toBe(1);
    expect(report.passed).toBe(0);
    expect(report.failures).toHaveLength(1);
    expect(report.failures[0]).toMatchObject({
      id: "broken-explain-case",
      prompt: "Missing inputs",
      issues: [{ path: "live_call", message: expect.stringContaining("requires topic, question, and labSnapshot") }],
    });
    expect(report.failures[0].diagnostic).toContain("Prompt eval failed: broken-explain-case");
    expect(report.failures[0].diagnostic).toContain("Missing inputs");
    expect(report.failures[0].diagnostic).toContain("requires topic, question, and labSnapshot");
  });
});
