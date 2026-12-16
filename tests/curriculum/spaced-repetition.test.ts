import { describe, it, expect } from "vitest";
import {
  REVIEW_INTERVALS_MS,
  getDueReviewTopics,
  getReviewIntervalMs,
  isDueForReview,
  refreshMasteryRecord,
  scheduleMasteryReview,
} from "../../src/curriculum/spaced-repetition.ts";
import type { TopicMasteryRecord } from "../../src/curriculum/schema.ts";

const BASE_MS = Date.UTC(2026, 11, 15, 12, 0, 0);
const BASE_ISO = new Date(BASE_MS).toISOString();

function record(overrides: Partial<TopicMasteryRecord> = {}): TopicMasteryRecord {
  return {
    topicId: "py.vars.assignment",
    status: "mastered",
    evidencePassed: ["condition_passed"],
    failedAssessmentAttempts: 0,
    ...overrides,
  };
}

describe("Spaced repetition intervals", () => {
  it("uses the documented 2m / 1d / 3d / 7d / 14d / 30d ladder with clamping", () => {
    expect(REVIEW_INTERVALS_MS).toEqual([
      2 * 60 * 1000,
      24 * 60 * 60 * 1000,
      3 * 24 * 60 * 60 * 1000,
      7 * 24 * 60 * 60 * 1000,
      14 * 24 * 60 * 60 * 1000,
      30 * 24 * 60 * 60 * 1000,
    ]);
    expect(getReviewIntervalMs(0)).toBe(2 * 60 * 1000);
    expect(getReviewIntervalMs(1)).toBe(24 * 60 * 60 * 1000);
    expect(getReviewIntervalMs(5)).toBe(30 * 24 * 60 * 60 * 1000);
    expect(getReviewIntervalMs(99)).toBe(30 * 24 * 60 * 60 * 1000);
    expect(getReviewIntervalMs(-3)).toBe(2 * 60 * 1000);
    expect(getReviewIntervalMs(1.9)).toBe(24 * 60 * 60 * 1000);
  });

  it("schedules the next review from mastery timestamps", () => {
    expect(scheduleMasteryReview({ masteredAtMs: BASE_MS, reviewCount: 0, isReview: false })).toEqual({
      lastMasteredAt: BASE_ISO,
      nextReviewAt: new Date(BASE_MS + 2 * 60 * 1000).toISOString(),
      reviewCount: 0,
    });
    expect(scheduleMasteryReview({ masteredAtMs: BASE_MS, reviewCount: 2, isReview: true })).toEqual({
      lastMasteredAt: BASE_ISO,
      nextReviewAt: new Date(BASE_MS + 3 * 24 * 60 * 60 * 1000).toISOString(),
      reviewCount: 2,
    });
    expect(scheduleMasteryReview({ masteredAtMs: BASE_MS, reviewCount: -2, isReview: false }).reviewCount).toBe(0);
  });
});

describe("Review due detection", () => {
  it("returns false for missing, non-mastered, unscheduled or invalid-date records", () => {
    expect(isDueForReview(undefined, BASE_MS)).toBe(false);
    expect(isDueForReview(null, BASE_MS)).toBe(false);
    expect(isDueForReview(record({ nextReviewAt: BASE_ISO }), BASE_MS)).toBe(true);
    expect(isDueForReview(record({ status: "in_progress", nextReviewAt: BASE_ISO }), BASE_MS)).toBe(false);
    expect(isDueForReview(record(), BASE_MS)).toBe(false);
    expect(isDueForReview(record({ nextReviewAt: "not-a-date" }), BASE_MS)).toBe(false);
    expect(isDueForReview(record({ nextReviewAt: BASE_ISO }), BASE_MS - 1)).toBe(false);
  });

  it("filters and sorts due topics by earliest nextReviewAt", () => {
    const topics = [
      { id: "t1", slug: "one", title: "One" },
      { id: "t2", slug: "two", title: "Two" },
      { id: "t3", slug: "three", title: "Three" },
      { id: "t4", slug: "four", title: "Four (future)" },
      { id: "t5", slug: "five", title: "Five (in progress)" },
    ];
    const masteryMap: Record<string, TopicMasteryRecord> = {
      t1: record({ topicId: "t1", nextReviewAt: new Date(BASE_MS - 1000).toISOString() }),
      t2: record({ topicId: "t2", nextReviewAt: new Date(BASE_MS - 5000).toISOString() }),
      t3: record({ topicId: "t3", nextReviewAt: BASE_ISO }),
      t4: record({ topicId: "t4", nextReviewAt: new Date(BASE_MS + 60_000).toISOString() }),
      t5: record({ topicId: "t5", status: "in_progress", nextReviewAt: new Date(BASE_MS - 10_000).toISOString() }),
    };
    const due = getDueReviewTopics(topics, masteryMap, BASE_MS);
    expect(due.map((item) => item.id)).toEqual(["t2", "t1", "t3"]);
    expect(due[0]).toMatchObject({ slug: "two", title: "Two", nextReviewAt: masteryMap.t2.nextReviewAt });
    expect(getDueReviewTopics(topics, {}, BASE_MS)).toEqual([]);
  });

  it("refresh advances reviewCount/timestamps and removes the topic from the due queue", () => {
    const before = record({
      lastMasteredAt: BASE_ISO,
      nextReviewAt: new Date(BASE_MS + 2 * 60 * 1000).toISOString(),
      reviewCount: 0,
    });
    const dueTime = BASE_MS + 2 * 60 * 1000;
    expect(isDueForReview(before, dueTime)).toBe(true);
    const refreshed = refreshMasteryRecord(before, dueTime);
    expect(refreshed.reviewCount).toBe(1);
    expect(refreshed.lastMasteredAt).toBe(new Date(dueTime).toISOString());
    expect(refreshed.nextReviewAt).toBe(new Date(dueTime + REVIEW_INTERVALS_MS[1]).toISOString());
    expect(isDueForReview(refreshed, dueTime)).toBe(false);
    expect(isDueForReview(refreshed, dueTime + REVIEW_INTERVALS_MS[1])).toBe(true);

    const legacy = record();
    const legacyRefreshed = refreshMasteryRecord(legacy, BASE_MS);
    expect(legacyRefreshed.reviewCount).toBe(1);
    expect(legacyRefreshed.lastMasteredAt).toBe(BASE_ISO);
    expect(legacyRefreshed.nextReviewAt).toBe(new Date(BASE_MS + REVIEW_INTERVALS_MS[1]).toISOString());
  });

  it("never modifies non-mastered records during refresh", () => {
    const inProgress = record({ status: "in_progress", nextReviewAt: BASE_ISO });
    expect(refreshMasteryRecord(inProgress, BASE_MS)).toBe(inProgress);
  });
});
