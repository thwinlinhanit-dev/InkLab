import crypto from "node:crypto";
import {
  BeatTimelineSchema,
  InkActionSchema,
  type Beat,
  type BeatTimeline,
  type InkAction,
} from "../src/engine/beat-schema.ts";
import type { LabStateSnapshot } from "../src/labs/registry.ts";
import { getServerDocument, setServerDocument } from "./credits-server.ts";

export const MAX_SHARE_PROJECTION_CHARS = 700_000;

export interface PublicShareProjection {
  shareId: string;
  version: 1;
  topicTitle: string;
  lessonTitle: string;
  beats: Beat[];
  initialLabSnapshot?: LabStateSnapshot;
  publishedAt: string;
}

function sanitizeActionForShare(action: InkAction): InkAction | null {
  // Uploaded learner images stay learner-owned and are never copied into the
  // public projection. Replays simply render the remaining ink on a clean stage.
  if (action.tool === "background_image") return null;
  const parsed = InkActionSchema.safeParse(action);
  return parsed.success ? parsed.data : null;
}

/** Drops private/large fields from a lab snapshot before it is ever published. */
export function sanitizeSnapshotForShare(snapshot: LabStateSnapshot | null | undefined): LabStateSnapshot | undefined {
  if (!snapshot || typeof snapshot !== "object") return undefined;
  const isPrivateKey = (key: string) =>
    /(userId|uid|email|owner|credit|note|token|ledger|secret|password|api[-_]?key|auth|cookie|image|photo|dataUrl)/i.test(
      key,
    );
  function clean(value: unknown, depth: number): unknown {
    if (value === null) return null;
    if (typeof value === "string") {
      // Uploaded image data URLs and other embedded binary payloads never
      // belong in a public projection.
      if (/^data:/i.test(value)) return undefined;
      return value.slice(0, 600);
    }
    if (typeof value === "number") return Number.isFinite(value) ? value : null;
    if (typeof value === "boolean") return value;
    if (depth >= 4) return undefined;
    if (Array.isArray(value)) {
      return value.slice(0, 60).map((item) => clean(item, depth + 1)).filter((item) => item !== undefined);
    }
    if (typeof value === "object") {
      const out: Record<string, unknown> = {};
      for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
        if (isPrivateKey(key)) continue;
        const cleaned = clean(nested, depth + 1);
        if (cleaned !== undefined) out[key] = cleaned;
      }
      return out;
    }
    return undefined;
  }
  const structured = clean(snapshot.structuredState ?? {}, 0);
  return {
    labId: String(snapshot.labId ?? "").slice(0, 60),
    summaryText: String(snapshot.summaryText ?? "").slice(0, 400),
    structuredState:
      structured && typeof structured === "object" && !Array.isArray(structured)
        ? (structured as Record<string, unknown>)
        : {},
    ...(snapshot.lastUserAction ? { lastUserAction: String(snapshot.lastUserAction).slice(0, 100) } : {}),
    error: null,
  };
}

/**
 * Builds the explicit read-only public projection. Contains only the lesson
 * replay and an optional sanitized initial lab snapshot — never notes, email,
 * ledger data, owner ids, audio blobs, or learner-uploaded images.
 */
export function buildShareProjection(params: {
  shareId: string;
  topicTitle: string;
  timeline: BeatTimeline;
  initialLabSnapshot?: LabStateSnapshot | null;
  now?: Date;
}): PublicShareProjection {
  const validated = BeatTimelineSchema.safeParse(params.timeline);
  if (!validated.success) {
    throw new Error("Cannot share an invalid BeatTimeline.");
  }
  const beats: Beat[] = validated.data.beats.slice(0, 8).map((beat) => {
    const actions = beat.inkActions
      .slice(0, 10)
      .map(sanitizeActionForShare)
      .filter((action): action is InkAction => Boolean(action));
    return {
      beatId: beat.beatId.slice(0, 80),
      speech: beat.speech.slice(0, 400),
      inkActions: actions,
      ...(beat.labCommand ? { labCommand: beat.labCommand } : {}),
      ...(beat.pauseForLearner ? { pauseForLearner: beat.pauseForLearner } : {}),
      ...(typeof beat.durationMs === "number" ? { durationMs: beat.durationMs } : {}),
      ...(beat.wordTimings ? { wordTimings: beat.wordTimings } : {}),
    };
  });
  const projection: PublicShareProjection = {
    shareId: params.shareId,
    version: 1,
    topicTitle: params.topicTitle.slice(0, 200),
    lessonTitle: validated.data.lessonTitle.slice(0, 200),
    beats,
    ...(params.initialLabSnapshot
      ? { initialLabSnapshot: sanitizeSnapshotForShare(params.initialLabSnapshot) }
      : {}),
    publishedAt: (params.now ?? new Date()).toISOString(),
  };
  if (JSON.stringify(projection).length > MAX_SHARE_PROJECTION_CHARS) {
    throw new Error("Lesson replay is too large to publish as a share link.");
  }
  return projection;
}

export function isValidShareId(shareId: string): boolean {
  return /^[A-Za-z0-9_-]{8,64}$/.test(shareId);
}

export function generateShareId(): string {
  return crypto.randomBytes(12).toString("base64url");
}

export interface CreateShareResult {
  shareId: string;
  url: string;
  projection: PublicShareProjection;
}

export async function publishShare(params: {
  ownerUid: string;
  topicTitle: string;
  timeline: BeatTimeline;
  initialLabSnapshot?: LabStateSnapshot | null;
}): Promise<CreateShareResult> {
  const shareId = generateShareId();
  const now = new Date();
  const projection = buildShareProjection({
    shareId,
    topicTitle: params.topicTitle,
    timeline: params.timeline,
    initialLabSnapshot: params.initialLabSnapshot,
    now,
  });
  await setServerDocument(`public_shares/${shareId}`, {
    shareId,
    published: true,
    revoked: false,
    projectionJson: JSON.stringify(projection),
    createdAt: now,
    updatedAt: now,
  });
  // Ownership lives outside the publicly readable document so the projection
  // can never leak the owner's uid.
  await setServerDocument(`share_ownership/${shareId}`, {
    shareId,
    ownerUid: params.ownerUid,
    createdAt: now,
  });
  return { shareId, url: `/share/${shareId}`, projection };
}

export type RevokeShareResult =
  | { status: "revoked" }
  | { status: "already_revoked" }
  | { status: "not_found" }
  | { status: "forbidden" };

export async function revokeShare(shareId: string, requesterUid: string): Promise<RevokeShareResult> {
  if (!isValidShareId(shareId)) return { status: "not_found" };
  const ownership = await getServerDocument(`share_ownership/${shareId}`);
  if (!ownership) return { status: "not_found" };
  if (ownership.ownerUid !== requesterUid) return { status: "forbidden" };
  const share = await getServerDocument(`public_shares/${shareId}`);
  if (!share) return { status: "not_found" };
  if (share.revoked === true || share.published !== true) return { status: "already_revoked" };
  await setServerDocument(
    `public_shares/${shareId}`,
    { published: false, revoked: true, updatedAt: new Date() },
    { merge: true },
  );
  return { status: "revoked" };
}

export async function getPublicShare(shareId: string): Promise<PublicShareProjection | null> {
  if (!isValidShareId(shareId)) return null;
  const share = await getServerDocument(`public_shares/${shareId}`);
  if (!share || share.revoked === true || share.published !== true) return null;
  if (typeof share.projectionJson !== "string") return null;
  try {
    const parsed = JSON.parse(share.projectionJson) as PublicShareProjection;
    if (!parsed || parsed.shareId !== shareId || !Array.isArray(parsed.beats)) return null;
    // Defense in depth: never serve a projection that fails current schema.
    const validated = BeatTimelineSchema.safeParse({
      lessonTitle: parsed.lessonTitle,
      beats: parsed.beats,
    });
    if (!validated.success) return null;
    return { ...parsed, beats: validated.data.beats };
  } catch {
    return null;
  }
}
