import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  where,
} from "firebase/firestore";
import type { Topic, TopicMasteryRecord } from "../curriculum/schema.ts";
import { refreshMasteryRecord, scheduleMasteryReview } from "../curriculum/spaced-repetition.ts";
import type { BeatTimeline } from "../engine/beat-schema.ts";
import type { LabStateSnapshot } from "../labs/registry.ts";
import { db, handleFirestoreError, OperationType } from "./firebase.ts";

export interface SavedLessonRecord {
  id: string;
  topicId: string;
  question: string;
  lessonTitle: string;
  beats: BeatTimeline["beats"];
  /** Captured lab state so replays reset the lab before Beat 1. Optional for legacy lessons. */
  initialLabSnapshot?: LabStateSnapshot;
}

function boundedString(value: unknown, max: number): string | undefined {
  return typeof value === "string" ? value.slice(0, max) : undefined;
}

/** Removes learner-owned data URLs and caps sizes so a lesson document stays under 1MB. */
export function sanitizeSnapshotForLesson(
  snapshot: LabStateSnapshot | null | undefined,
): LabStateSnapshot | undefined {
  if (!snapshot || typeof snapshot !== "object") return undefined;
  function clean(value: unknown, depth: number): unknown {
    if (value === null) return null;
    if (typeof value === "string") {
      if (/^data:/i.test(value)) return undefined;
      return value.slice(0, 600);
    }
    if (typeof value === "number") return Number.isFinite(value) ? value : null;
    if (typeof value === "boolean") return value;
    if (depth >= 4) return undefined;
    if (Array.isArray(value)) {
      return value
        .slice(0, 60)
        .map((item) => clean(item, depth + 1))
        .filter((item) => item !== undefined);
    }
    if (typeof value === "object") {
      const out: Record<string, unknown> = {};
      for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
        if (/^(userId|uid|email|ownerUid|credits?|notes?|tokens?|ledger)/i.test(key)) continue;
        const cleaned = clean(nested, depth + 1);
        if (cleaned !== undefined) out[key] = cleaned;
      }
      return out;
    }
    return undefined;
  }
  const structured = clean(snapshot.structuredState ?? {}, 0);
  const sanitized: LabStateSnapshot = {
    labId: String(snapshot.labId ?? "").slice(0, 60),
    summaryText: String(snapshot.summaryText ?? "").slice(0, 400),
    structuredState:
      structured && typeof structured === "object" && !Array.isArray(structured)
        ? (structured as Record<string, unknown>)
        : {},
    ...(snapshot.lastUserAction
      ? { lastUserAction: String(snapshot.lastUserAction).slice(0, 100) }
      : {}),
    error: null,
  };
  if (JSON.stringify(sanitized).length > 250_000) return undefined;
  return sanitized;
}

export async function loadUserMastery(
  userId: string,
): Promise<Record<string, TopicMasteryRecord>> {
  const path = `users/${userId}/mastery`;
  try {
    const q = query(
      collection(db, "users", userId, "mastery"),
      where("userId", "==", userId),
      limit(50),
    );
    const snap = await getDocs(q);
    const map: Record<string, TopicMasteryRecord> = {};
    for (const d of snap.docs) {
      const data = d.data();
      const topicId = String(data.topicId);
      const lastMasteredAt = boundedString(data.lastMasteredAt, 40);
      const nextReviewAt = boundedString(data.nextReviewAt, 40);
      map[topicId] = {
        topicId,
        status: data.status === "mastered" ? "mastered" : "in_progress",
        evidencePassed: Array.isArray(data.evidencePassed)
          ? data.evidencePassed.map(String).slice(0, 20)
          : [],
        failedAssessmentAttempts: Number(data.failedAssessmentAttempts ?? 0),
        ...(lastMasteredAt ? { lastMasteredAt } : {}),
        ...(nextReviewAt ? { nextReviewAt } : {}),
        ...(typeof data.reviewCount === "number" && Number.isFinite(data.reviewCount)
          ? { reviewCount: Math.max(0, Math.floor(data.reviewCount)) }
          : {}),
      };
    }
    return map;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function recordTopicAssessmentResult(
  userId: string,
  topic: Topic,
  passed: boolean,
  evidenceIds: string[],
): Promise<TopicMasteryRecord> {
  const ref = doc(db, "users", userId, "mastery", topic.slug);
  const path = `users/${userId}/mastery/${topic.slug}`;

  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      const boundedEvidence = evidenceIds.slice(0, 20);
      const nowMs = Date.now();

      if (!snap.exists()) {
        const scheduled = passed
          ? scheduleMasteryReview({ masteredAtMs: nowMs, reviewCount: 0, isReview: false })
          : null;
        const record: TopicMasteryRecord = {
          topicId: topic.id,
          status: passed ? "mastered" : "in_progress",
          evidencePassed: boundedEvidence,
          failedAssessmentAttempts: passed ? 0 : 1,
          ...(scheduled ? scheduled : {}),
        };
        tx.set(ref, {
          userId,
          topicId: topic.id,
          topicSlug: topic.slug,
          status: record.status,
          evidencePassed: record.evidencePassed,
          failedAssessmentAttempts: record.failedAssessmentAttempts,
          ...(record.lastMasteredAt ? { lastMasteredAt: record.lastMasteredAt } : {}),
          ...(record.nextReviewAt ? { nextReviewAt: record.nextReviewAt } : {}),
          ...(typeof record.reviewCount === "number" ? { reviewCount: record.reviewCount } : {}),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return record;
      }

      const prev = snap.data();
      const prevStatus = prev.status === "mastered" ? "mastered" : "in_progress";
      const nextStatus = passed || prevStatus === "mastered" ? "mastered" : "in_progress";
      const prevEvidence = Array.isArray(prev.evidencePassed) ? prev.evidencePassed.map(String) : [];
      const mergedEvidence = Array.from(new Set([...prevEvidence, ...boundedEvidence])).slice(0, 20);
      const nextFailures = passed
        ? Number(prev.failedAssessmentAttempts ?? 0)
        : Number(prev.failedAssessmentAttempts ?? 0) + 1;

      const prevLastMasteredAt = boundedString(prev.lastMasteredAt, 40);
      const prevNextReviewAt = boundedString(prev.nextReviewAt, 40);
      const prevReviewCount =
        typeof prev.reviewCount === "number" && Number.isFinite(prev.reviewCount)
          ? Math.max(0, Math.floor(prev.reviewCount))
          : 0;

      let scheduled: { lastMasteredAt?: string; nextReviewAt?: string; reviewCount?: number } = {
        ...(prevLastMasteredAt ? { lastMasteredAt: prevLastMasteredAt } : {}),
        ...(prevNextReviewAt ? { nextReviewAt: prevNextReviewAt } : {}),
        ...(prevStatus === "mastered" || prevReviewCount > 0
          ? { reviewCount: prevReviewCount }
          : {}),
      };

      if (passed) {
        if (prevStatus === "mastered") {
          // Completing a spaced-repetition refresh advances the interval.
          const refreshed = refreshMasteryRecord(
            {
              topicId: topic.id,
              status: "mastered",
              evidencePassed: mergedEvidence,
              failedAssessmentAttempts: 0,
              lastMasteredAt: prevLastMasteredAt,
              nextReviewAt: prevNextReviewAt,
              reviewCount: prevReviewCount,
            },
            nowMs,
          );
          scheduled = {
            lastMasteredAt: refreshed.lastMasteredAt,
            nextReviewAt: refreshed.nextReviewAt,
            reviewCount: refreshed.reviewCount,
          };
        } else {
          scheduled = scheduleMasteryReview({
            masteredAtMs: nowMs,
            reviewCount: 0,
            isReview: false,
          });
        }
      }

      tx.update(ref, {
        status: nextStatus,
        evidencePassed: mergedEvidence,
        failedAssessmentAttempts: nextFailures,
        ...(scheduled.lastMasteredAt ? { lastMasteredAt: scheduled.lastMasteredAt } : {}),
        ...(scheduled.nextReviewAt ? { nextReviewAt: scheduled.nextReviewAt } : {}),
        ...(typeof scheduled.reviewCount === "number"
          ? { reviewCount: scheduled.reviewCount }
          : {}),
        updatedAt: serverTimestamp(),
      });

      return {
        topicId: topic.id,
        status: nextStatus,
        evidencePassed: mergedEvidence,
        failedAssessmentAttempts: nextFailures,
        ...(scheduled.lastMasteredAt ? { lastMasteredAt: scheduled.lastMasteredAt } : {}),
        ...(scheduled.nextReviewAt ? { nextReviewAt: scheduled.nextReviewAt } : {}),
        ...(typeof scheduled.reviewCount === "number"
          ? { reviewCount: scheduled.reviewCount }
          : {}),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveLessonReplay(
  userId: string,
  topicId: string,
  question: string,
  timeline: BeatTimeline,
  initialLabSnapshot?: LabStateSnapshot | null,
): Promise<string> {
  const lessonRef = doc(collection(db, "users", userId, "saved_lessons"));
  const path = `users/${userId}/saved_lessons/${lessonRef.id}`;

  // Strip base64 audio blobs so saved lessons stay compact under Firestore 1MB cap
  const compactBeats = timeline.beats.slice(0, 8).map((b) => ({
    beatId: b.beatId,
    speech: b.speech.slice(0, 400),
    inkActions: b.inkActions.slice(0, 10),
    ...(b.labCommand ? { labCommand: b.labCommand } : {}),
    ...(b.pauseForLearner ? { pauseForLearner: b.pauseForLearner } : {}),
    ...(typeof b.durationMs === "number" ? { durationMs: b.durationMs } : {}),
    ...(b.wordTimings ? { wordTimings: b.wordTimings.slice(0, 80) } : {}),
  }));
  const sanitizedSnapshot = sanitizeSnapshotForLesson(initialLabSnapshot);

  try {
    await setDoc(lessonRef, {
      userId,
      topicId: topicId.slice(0, 100),
      question: question.slice(0, 500) || "Guided lesson",
      lessonTitle: timeline.lessonTitle.slice(0, 200),
      beats: compactBeats,
      ...(sanitizedSnapshot ? { initialLabSnapshot: sanitizedSnapshot } : {}),
      createdAt: serverTimestamp(),
    });
    return lessonRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function loadSavedLessonsForTopic(
  userId: string,
  topicId: string,
): Promise<SavedLessonRecord[]> {
  const path = `users/${userId}/saved_lessons`;
  try {
    const q = query(
      collection(db, "users", userId, "saved_lessons"),
      where("userId", "==", userId),
      limit(30),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        const createdMs = data.createdAt?.toMillis?.() ?? 0;
        const rawSnapshot = data.initialLabSnapshot as
          | { labId?: unknown; summaryText?: unknown; structuredState?: unknown; lastUserAction?: unknown }
          | undefined;
        const initialLabSnapshot: LabStateSnapshot | undefined =
          rawSnapshot &&
          typeof rawSnapshot === "object" &&
          typeof rawSnapshot.labId === "string" &&
          rawSnapshot.structuredState &&
          typeof rawSnapshot.structuredState === "object"
            ? {
                labId: rawSnapshot.labId,
                summaryText: String(rawSnapshot.summaryText ?? ""),
                structuredState: rawSnapshot.structuredState as Record<string, unknown>,
                ...(typeof rawSnapshot.lastUserAction === "string"
                  ? { lastUserAction: rawSnapshot.lastUserAction }
                  : {}),
                error: null,
              }
            : undefined;
        return {
          id: d.id,
          topicId: String(data.topicId),
          question: String(data.question),
          lessonTitle: String(data.lessonTitle),
          beats: Array.isArray(data.beats) ? data.beats : [],
          ...(initialLabSnapshot ? { initialLabSnapshot } : {}),
          createdMs,
        };
      })
      .filter((item) => item.topicId === topicId)
      .sort((a, b) => b.createdMs - a.createdMs)
      .slice(0, 10)
      .map(({ createdMs: _ignored, ...rest }) => rest);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
