import type { TopicMasteryRecord } from "./schema.ts";

/**
 * Spaced-repetition schedule. The first refresh is due 2 minutes after mastery
 * (a quick active-recall check), then intervals expand exponentially.
 */
export const REVIEW_INTERVALS_MS = [
  2 * 60 * 1000, // 2 minutes
  24 * 60 * 60 * 1000, // 1 day
  3 * 24 * 60 * 60 * 1000, // 3 days
  7 * 24 * 60 * 60 * 1000, // 7 days
  14 * 24 * 60 * 60 * 1000, // 14 days
  30 * 24 * 60 * 60 * 1000, // 30 days
] as const;

export function getReviewIntervalMs(reviewCount: number): number {
  const idx = Math.max(0, Math.min(REVIEW_INTERVALS_MS.length - 1, Math.floor(reviewCount)));
  return REVIEW_INTERVALS_MS[idx];
}

/**
 * Computes the spaced-repetition timestamps for a mastery result.
 * Legacy records without these fields remain valid; new mastery writes always
 * schedule the next review.
 */
export function scheduleMasteryReview(params: {
  masteredAtMs: number;
  reviewCount: number;
  isReview: boolean;
}): { lastMasteredAt: string; nextReviewAt: string; reviewCount: number } {
  const now = params.masteredAtMs;
  const nextCount = Math.max(0, params.reviewCount);
  return {
    lastMasteredAt: new Date(now).toISOString(),
    nextReviewAt: new Date(now + getReviewIntervalMs(nextCount)).toISOString(),
    reviewCount: nextCount,
  };
}

export function isDueForReview(record: TopicMasteryRecord | undefined | null, nowMs: number): boolean {
  if (!record || record.status !== "mastered" || !record.nextReviewAt) return false;
  const due = Date.parse(record.nextReviewAt);
  return Number.isFinite(due) && due <= nowMs;
}

export function getDueReviewTopics(
  topics: ReadonlyArray<{ id: string; slug: string; title: string }>,
  masteryMap: Record<string, TopicMasteryRecord>,
  nowMs: number,
): Array<{ id: string; slug: string; title: string; nextReviewAt: string }> {
  const due: Array<{ id: string; slug: string; title: string; nextReviewAt: string }> = [];
  for (const topic of topics) {
    const rec = masteryMap[topic.id];
    if (isDueForReview(rec, nowMs) && rec?.nextReviewAt) {
      due.push({ ...topic, nextReviewAt: rec.nextReviewAt });
    }
  }
  return due.sort((a, b) => Date.parse(a.nextReviewAt) - Date.parse(b.nextReviewAt));
}

/**
 * Applies a completed refresh: updates lastMasteredAt and advances the
 * interval (reviewCount += 1) so the topic leaves the due queue.
 */
export function refreshMasteryRecord(
  record: TopicMasteryRecord,
  nowMs: number,
): TopicMasteryRecord {
  if (record.status !== "mastered") return record;
  const nextCount = (record.reviewCount ?? 0) + 1;
  return {
    ...record,
    ...scheduleMasteryReview({ masteredAtMs: nowMs, reviewCount: nextCount, isReview: true }),
  };
}
