import { describe, it, expect, vi } from "vitest";
import {
  EXPLANATION_CACHE_TTL_MS,
  computeExplanationCacheKey,
  computePromptVersion,
  computePromptVersionFor,
  createExplanationCache,
  hashLabState,
  isCacheableExplainRequest,
  normalizeQuestion,
  parseCachedTimeline,
  type ExplanationCacheRemote,
} from "../../server/explanation-cache.ts";
import type { BeatTimeline } from "../../src/engine/beat-schema.ts";

function sampleTimeline(title = "Sample"): BeatTimeline {
  return {
    lessonTitle: title,
    beats: [
      {
        beatId: "beat-1",
        speech: "Variables point at heap objects.",
        inkActions: [
          { tool: "draw_box", id: "box1", x: 100, y: 100, w: 200, h: 80, color: "#1e293b", delayMs: 0, durationMs: 500 },
        ],
      },
    ],
  };
}

describe("Explanation cache keys and scope", () => {
  it("normalizes questions and hashes only structured lab state", () => {
    expect(normalizeQuestion("  Why   Did X Change? ")).toBe("why did x change?");
    const a = hashLabState({ structuredState: { b: 2, a: [1, { y: 2, x: 1 }] }, lastUserAction: "idle" });
    const b = hashLabState({ structuredState: { a: [1, { x: 1, y: 2 }], b: 2 }, lastUserAction: "idle" });
    const c = hashLabState({ structuredState: { a: [1, { x: 1, y: 2 }], b: 2 }, lastUserAction: "run" });
    expect(a).toBe(b);
    expect(a).toHaveLength(32);
    expect(a).not.toBe(c);
  });

  it("builds stable cache keys that are case/whitespace insensitive and prompt-version aware", () => {
    const base = {
      topicId: "py.vars.assignment",
      question: "Why did X change?",
      labSnapshot: { structuredState: { a: 1 }, lastUserAction: "idle" },
      promptVersion: computePromptVersion("gemini-3-flash"),
    };
    const key = computeExplanationCacheKey(base);
    expect(key).toMatch(/^explain_[a-f0-9]{40}$/);
    expect(key).toBe(computeExplanationCacheKey({ ...base, question: " why   did x change? " }));
    expect(key).not.toBe(computeExplanationCacheKey({ ...base, question: "Why did Y change?" }));
    expect(key).not.toBe(computeExplanationCacheKey({ ...base, topicId: "py.vars.aliasing" }));
    expect(key).not.toBe(computeExplanationCacheKey({ ...base, promptVersion: "other-version" }));
    expect(key).not.toBe(
      computeExplanationCacheKey({
        ...base,
        labSnapshot: { structuredState: { a: 2 }, lastUserAction: "idle" },
      }),
    );
    expect(computePromptVersion("model-a")).toBe(computePromptVersion("model-a"));
    expect(computePromptVersion("model-a")).not.toBe(computePromptVersion("model-b"));
    expect(computePromptVersion("model-a")).toHaveLength(24);
  });

  it("changes the cache prompt version whenever the explain prompt or schema changes", () => {
    const base = computePromptVersionFor({ model: "gemini-3-flash" });
    expect(
      computePromptVersionFor({ model: "gemini-3-flash", instruction: "changed instruction" }),
    ).not.toBe(base);
    expect(
      computePromptVersionFor({ model: "gemini-3-flash", timelineSchema: "changed schema" }),
    ).not.toBe(base);
    expect(
      computePromptVersionFor({ model: "gemini-3-flash", beatSchemaVersion: "beat schema v999" }),
    ).not.toBe(base);
    expect(computePromptVersionFor({ model: "gemini-3-flash" })).toBe(base);
  });

  it("caches only default-state sampleQuestion and misconception requests", () => {
    const topic = {
      sampleQuestion: "Why did changing b also change a?",
      misconceptions: ["b = a creates a copy"],
    };
    const defaultSnapshot = { structuredState: { code: "a = [1]" }, lastUserAction: "idle" };
    expect(
      isCacheableExplainRequest({
        topic,
        question: "  why did CHANGING b   also change a? ",
        labSnapshot: defaultSnapshot,
      }),
    ).toBe(true);
    expect(
      isCacheableExplainRequest({
        topic,
        question: 'Why is "b = a creates a copy" a misconception here?',
        labSnapshot: { structuredState: {}, lastUserAction: "loaded_topic" },
      }),
    ).toBe(true);
    expect(
      isCacheableExplainRequest({
        topic,
        question: "Why did changing b also change a?",
        labSnapshot: { structuredState: {}, lastUserAction: undefined },
      }),
    ).toBe(true);
    expect(
      isCacheableExplainRequest({
        topic,
        question: "Why did changing b also change a?",
        labSnapshot: { structuredState: {}, lastUserAction: "step_forward" },
      }),
    ).toBe(false);
    expect(
      isCacheableExplainRequest({
        topic,
        question: "Why did changing b also change a?",
        labSnapshot: defaultSnapshot,
        imageAttached: true,
      }),
    ).toBe(false);
    expect(isCacheableExplainRequest({ topic, question: "Explain something else", labSnapshot: defaultSnapshot })).toBe(false);
    expect(isCacheableExplainRequest({ topic, question: "   ", labSnapshot: defaultSnapshot })).toBe(false);
    expect(isCacheableExplainRequest({ topic, question: "x".repeat(501), labSnapshot: defaultSnapshot })).toBe(false);
    expect(
      isCacheableExplainRequest({
        topic,
        question: "Why did changing b also change a?",
        labSnapshot: { structuredState: { imageDataUrl: "data:image/png;base64,AAAA" }, lastUserAction: "idle" },
      }),
    ).toBe(false);
    expect(
      isCacheableExplainRequest({
        topic,
        question: "Why did changing b also change a?",
        labSnapshot: { structuredState: { code: "x".repeat(600) }, lastUserAction: "idle" },
      }),
    ).toBe(false);
  });

  it("re-validates cached timelines against the current schema", () => {
    expect(parseCachedTimeline(JSON.stringify(sampleTimeline()))).not.toBeNull();
    expect(parseCachedTimeline(sampleTimeline())).not.toBeNull();
    expect(parseCachedTimeline("{bad json")).toBeNull();
    expect(parseCachedTimeline({ lessonTitle: "Missing beats", beats: [] })).toBeNull();
    expect(
      parseCachedTimeline({
        lessonTitle: "bad target",
        beats: [{ beatId: "b1", speech: "hi", inkActions: [{ tool: "highlight", targetId: "missing" }] }],
      }),
    ).toBeNull();
  });
});

describe("Two-tier explanation cache", () => {
  it("stores validated timelines and serves memory hits until TTL expiry", async () => {
    let now = 1_000_000;
    const cache = createExplanationCache({ now: () => now });
    await cache.set("k1", sampleTimeline("Cached"));
    expect(cache.size()).toBe(1);
    const hit = await cache.get("k1");
    expect(hit?.lessonTitle).toBe("Cached");
    now += EXPLANATION_CACHE_TTL_MS;
    expect(await cache.get("k1")).toBeNull();
    expect(cache.size()).toBe(0);
    expect(await cache.get("missing")).toBeNull();
  });

  it("evicts the oldest in-memory entries beyond memoryLimit", async () => {
    const cache = createExplanationCache({ memoryLimit: 2 });
    await cache.set("a", sampleTimeline("A"));
    await cache.set("b", sampleTimeline("B"));
    await cache.set("c", sampleTimeline("C"));
    expect(cache.size()).toBe(2);
    expect(await cache.get("a")).toBeNull();
    expect((await cache.get("b"))?.lessonTitle).toBe("B");
    expect((await cache.get("c"))?.lessonTitle).toBe("C");
  });

  it("refuses to cache or write timelines that fail schema validation", async () => {
    const remote: ExplanationCacheRemote = { get: vi.fn(async () => null), set: vi.fn(async () => undefined) };
    const cache = createExplanationCache({ remote });
    await cache.set("bad", { lessonTitle: "nope", beats: [] } as unknown as BeatTimeline);
    expect(cache.size()).toBe(0);
    expect(remote.set).not.toHaveBeenCalled();
  });

  it("uses the remote tier on memory misses, promotes hits, and tolerates remote failures", async () => {
    let now = 5_000_000;
    const payload = JSON.stringify(sampleTimeline("Remote"));
    const remoteExpiry = now + 10_000;
    const remote: ExplanationCacheRemote = {
      get: vi.fn(async (key: string) =>
        key === "remote-key" ? { payload, expiresAtMs: remoteExpiry } : null,
      ),
      set: vi.fn(async () => undefined),
    };
    const cache = createExplanationCache({ remote, now: () => now, ttlMs: 60_000 });
    const first = await cache.get("remote-key");
    expect(first?.lessonTitle).toBe("Remote");
    expect(remote.get).toHaveBeenCalledTimes(1);
    // Promoted to memory: second read does not touch the remote tier.
    const second = await cache.get("remote-key");
    expect(second?.lessonTitle).toBe("Remote");
    expect(remote.get).toHaveBeenCalledTimes(1);

    await cache.set("fresh", sampleTimeline("Fresh"));
    expect(remote.set).toHaveBeenCalledWith("fresh", expect.any(String), new Date(now + 60_000));

    now += 20_000;
    expect(await cache.get("remote-key")).toBeNull();

    const failingRemote: ExplanationCacheRemote = {
      get: vi.fn(async () => {
        throw new Error("firestore unavailable");
      }),
      set: vi.fn(async () => {
        throw new Error("firestore unavailable");
      }),
    };
    const resilient = createExplanationCache({ remote: failingRemote });
    await expect(resilient.set("x", sampleTimeline("X"))).resolves.toBeUndefined();
    expect((await resilient.get("x"))?.lessonTitle).toBe("X");
    expect(await resilient.get("missing")).toBeNull();
  });

  it("rejects invalid or expired remote payloads without promoting them", async () => {
    let now = 10_000;
    const remote: ExplanationCacheRemote = {
      get: vi.fn(async (key: string) =>
        key === "expired"
          ? { payload: JSON.stringify(sampleTimeline()), expiresAtMs: now - 1 }
          : { payload: "{not valid timeline", expiresAtMs: now + 100_000 },
      ),
      set: vi.fn(async () => undefined),
    };
    const cache = createExplanationCache({ remote, now: () => now });
    expect(await cache.get("expired")).toBeNull();
    expect(await cache.get("corrupt")).toBeNull();
    expect(cache.size()).toBe(0);
  });
});
