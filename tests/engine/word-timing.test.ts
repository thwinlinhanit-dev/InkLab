import { describe, it, expect } from "vitest";
import {
  estimateWordTimings,
  resolveInkActionDelayMs,
} from "../../src/engine/audio/word-timing.ts";
import type { WordTiming } from "../../src/engine/beat-schema.ts";

const TIMINGS: WordTiming[] = [
  { word: "Now", startMs: 0, endMs: 200 },
  { word: "watch", startMs: 220, endMs: 480 },
  { word: "the", startMs: 500, endMs: 580 },
  { word: "box,", startMs: 600, endMs: 800 },
  { word: "quickly!", startMs: 900, endMs: 1100 },
];

describe("resolveInkActionDelayMs", () => {
  it("matches exact word cues case-insensitively and ignores punctuation", () => {
    expect(resolveInkActionDelayMs({ delayMs: 50, wordCue: "watch" }, TIMINGS)).toBe(220);
    expect(resolveInkActionDelayMs({ delayMs: 50, wordCue: "BOX" }, TIMINGS)).toBe(600);
    expect(resolveInkActionDelayMs({ delayMs: 50, wordCue: "quickly" }, TIMINGS)).toBe(900);
  });

  it("matches phrase cues on their first word after exact match fails", () => {
    expect(resolveInkActionDelayMs({ delayMs: 50, wordCue: "box, quickly!" }, TIMINGS)).toBe(600);
    expect(resolveInkActionDelayMs({ delayMs: 50, wordCue: "Now watch" }, TIMINGS)).toBe(0);
  });

  it("uses the authored delay when timings/cue are missing or not found", () => {
    expect(resolveInkActionDelayMs({ delayMs: 350, wordCue: "missing" }, TIMINGS)).toBe(350);
    expect(resolveInkActionDelayMs({ delayMs: 350, wordCue: "the" }, [])).toBe(350);
    expect(resolveInkActionDelayMs({ delayMs: 350, wordCue: "the" }, undefined)).toBe(350);
    expect(resolveInkActionDelayMs({ delayMs: 350 }, TIMINGS)).toBe(350);
    expect(resolveInkActionDelayMs({ delayMs: 350, wordCue: "!!!" }, TIMINGS)).toBe(350);
    expect(resolveInkActionDelayMs({ wordCue: "missing" }, TIMINGS)).toBe(0);
  });

  it("handles unsorted timings and clamps invalid/negative delays", () => {
    const unsorted = [...TIMINGS].reverse();
    expect(resolveInkActionDelayMs({ delayMs: 10, wordCue: "watch" }, unsorted)).toBe(220);
    expect(resolveInkActionDelayMs({ delayMs: -100 }, TIMINGS)).toBe(0);
    expect(resolveInkActionDelayMs({ delayMs: Number.NaN }, TIMINGS)).toBe(0);
    const withNegativeStart: WordTiming[] = [{ word: "Oops", startMs: -50, endMs: 100 }];
    expect(resolveInkActionDelayMs({ delayMs: 20, wordCue: "Oops" }, withNegativeStart)).toBe(0);
  });
});

describe("estimateWordTimings", () => {
  it("produces ordered, proportional timings that cover the duration", () => {
    const timings = estimateWordTimings("Draw the box now", 1200);
    expect(timings.map((t) => t.word)).toEqual(["Draw", "the", "box", "now"]);
    expect(timings[0].startMs).toBe(0);
    expect(timings[0].endMs).toBeGreaterThan(0);
    for (let i = 1; i < timings.length; i += 1) {
      expect(timings[i].startMs).toBeGreaterThanOrEqual(timings[i - 1].startMs);
      expect(timings[i].startMs).toBe(timings[i - 1].endMs);
      expect(timings[i].endMs).toBeGreaterThan(timings[i].startMs);
    }
    expect(timings[timings.length - 1].endMs).toBe(1200);
  });

  it("gives longer words proportionally more time", () => {
    const timings = estimateWordTimings("a extraordinarily", 1000);
    expect(timings[1].endMs - timings[1].startMs).toBeGreaterThan(timings[0].endMs - timings[0].startMs);
    expect(timings[1].endMs).toBe(1000);
  });

  it("returns an empty list for blank speech, non-positive durations, and caps at 80 words", () => {
    expect(estimateWordTimings("", 1000)).toEqual([]);
    expect(estimateWordTimings("   ", 1000)).toEqual([]);
    expect(estimateWordTimings("hello", 0)).toEqual([]);
    expect(estimateWordTimings("hello", -500)).toEqual([]);
    const many = Array.from({ length: 100 }, (_, i) => `w${i}`).join(" ");
    const timings = estimateWordTimings(many, 5000);
    expect(timings).toHaveLength(80);
    expect(timings[timings.length - 1].endMs).toBeLessThanOrEqual(5000);
  });
});
