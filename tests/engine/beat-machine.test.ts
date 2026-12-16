import { describe, it, expect } from "vitest";
import { createActor } from "xstate";
import { beatPlayerMachine, getActiveBeat } from "../../src/engine/beat-machine.ts";
import type { BeatTimeline } from "../../src/engine/beat-schema.ts";

const SAMPLE_TIMELINE: BeatTimeline = {
  lessonTitle: "List Aliasing Intro",
  beats: [
    {
      beatId: "b1",
      speech: "First, Python creates a list object [1, 2] on the heap and binds name a to it.",
      inkActions: [
        { tool: "draw_box", id: "var_a", x: 120, y: 150, w: 120, h: 60, label: "a", color: "#0f172a", delayMs: 0, durationMs: 400 },
        { tool: "draw_box", id: "heap_list", x: 500, y: 140, w: 220, h: 80, label: "[1, 2]", color: "#0284c7", delayMs: 300, durationMs: 400 },
        { tool: "draw_arrow", id: "arrow_a", from: [240, 180], to: [500, 180], color: "#0284c7", delayMs: 600, durationMs: 350 },
      ],
    },
    {
      beatId: "b2",
      speech: "Now try stepping to line 2 in the Python lab to bind b = a.",
      inkActions: [
        { tool: "draw_box", id: "var_b", x: 120, y: 270, w: 120, h: 60, label: "b", color: "#0f172a", delayMs: 0, durationMs: 400 },
        { tool: "draw_arrow", id: "arrow_b", from: [240, 300], to: [500, 195], color: "#059669", delayMs: 350, durationMs: 400 },
      ],
      pauseForLearner: {
        prompt: "Step forward to execute b = a.",
        expectedCondition: "aliased_same_heap:a,b",
      },
    },
    {
      beatId: "b3",
      speech: "Notice both arrows point to the exact same heap object!",
      inkActions: [
        { tool: "highlight", targetId: "heap_list", color: "#f59e0b", delayMs: 0, durationMs: 500 },
      ],
    },
  ],
};

describe("Beat Player XState v5 Machine", () => {
  it("plays beats, pauses for learner checkpoint, and completes", () => {
    const actor = createActor(beatPlayerMachine);
    actor.start();

    expect(actor.getSnapshot().value).toBe("idle");

    actor.send({ type: "LOAD_START" });
    expect(actor.getSnapshot().value).toBe("loading_explanation");

    actor.send({ type: "LOAD_SUCCESS", timeline: SAMPLE_TIMELINE });
    expect(actor.getSnapshot().value).toBe("playing_beat");
    expect(getActiveBeat(actor.getSnapshot().context)?.beatId).toBe("b1");

    // Beat 1 ends -> advances to Beat 2
    actor.send({ type: "BEAT_ENDED" });
    expect(actor.getSnapshot().value).toBe("playing_beat");
    expect(getActiveBeat(actor.getSnapshot().context)?.beatId).toBe("b2");

    // Beat 2 has pauseForLearner -> transitions to waiting_for_learner
    actor.send({ type: "BEAT_ENDED" });
    expect(actor.getSnapshot().value).toBe("waiting_for_learner");

    // Learner completes condition -> advances to Beat 3
    actor.send({ type: "LEARNER_CHECK_PASSED" });
    expect(actor.getSnapshot().value).toBe("playing_beat");
    expect(getActiveBeat(actor.getSnapshot().context)?.beatId).toBe("b3");

    // Beat 3 ends -> completes lesson
    actor.send({ type: "BEAT_ENDED" });
    expect(actor.getSnapshot().value).toBe("completed");
  });

  it("supports pause, resume, and replay beat", () => {
    const actor = createActor(beatPlayerMachine);
    actor.start();
    actor.send({ type: "LOAD_SUCCESS", timeline: SAMPLE_TIMELINE });

    actor.send({ type: "PAUSE" });
    expect(actor.getSnapshot().value).toBe("paused");

    actor.send({ type: "RESUME" });
    expect(actor.getSnapshot().value).toBe("playing_beat");

    const nonceBefore = actor.getSnapshot().context.playbackNonce;
    actor.send({ type: "REPLAY_BEAT" });
    expect(actor.getSnapshot().value).toBe("playing_beat");
    expect(actor.getSnapshot().context.playbackNonce).toBeGreaterThan(nonceBefore);
  });

  it("supports jumping directly to valid beat indices and ignores out-of-range indices", () => {
    const actor = createActor(beatPlayerMachine);
    actor.start();
    actor.send({ type: "LOAD_SUCCESS", timeline: SAMPLE_TIMELINE });

    actor.send({ type: "JUMP_TO_BEAT", index: 2 });
    expect(actor.getSnapshot().value).toBe("playing_beat");
    expect(getActiveBeat(actor.getSnapshot().context)?.beatId).toBe("b3");

    actor.send({ type: "JUMP_TO_BEAT", index: 99 });
    expect(getActiveBeat(actor.getSnapshot().context)?.beatId).toBe("b3");
  });
});
