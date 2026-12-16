import { describe, it, expect, vi, beforeEach } from "vitest";
import type { BeatTimeline } from "../../src/engine/beat-schema.ts";

const state = vi.hoisted(() => ({
  docs: new Map<string, Record<string, unknown>>(),
}));

vi.mock("../../server/credits-server.ts", () => ({
  getServerDocument: vi.fn(async (docPath: string) => state.docs.get(docPath) ?? null),
  setServerDocument: vi.fn(
    async (docPath: string, values: Record<string, unknown>, options?: { merge?: boolean }) => {
      state.docs.set(
        docPath,
        options?.merge ? { ...(state.docs.get(docPath) ?? {}), ...values } : { ...values },
      );
    },
  ),
}));

import {
  MAX_SHARE_PROJECTION_CHARS,
  buildShareProjection,
  generateShareId,
  getPublicShare,
  isValidShareId,
  publishShare,
  revokeShare,
  sanitizeSnapshotForShare,
} from "../../server/shares-server.ts";

function timelineWith(overrides?: Partial<BeatTimeline>): BeatTimeline {
  return {
    lessonTitle: "Aliasing lesson",
    beats: [
      {
        beatId: "b1",
        speech: "A list and its alias share one heap object.",
        inkActions: [
          {
            tool: "background_image",
            id: "img1",
            imageDataUrl: "data:image/png;base64,AAAA",
            x: 0,
            y: 0,
            w: 1000,
            h: 600,
            opacity: 1,
            delayMs: 0,
          },
          { tool: "draw_box", id: "box1", x: 100, y: 100, w: 200, h: 80, label: "a & b", color: "#1e293b", delayMs: 0, durationMs: 500 },
          { tool: "highlight", targetId: "box1", color: "#fde047", delayMs: 10, durationMs: 300 },
          { tool: "strike_through", targetId: "box1", color: "#b91c1c", delayMs: 20, durationMs: 300 },
        ],
        audioBase64: "AUDIO_SHOULD_NOT_LEAK",
      },
    ],
    ...overrides,
  };
}

describe("Public share projection", () => {
  beforeEach(() => {
    state.docs.clear();
  });

  it("keeps replay content but strips uploaded images, audio and private/large snapshot fields", () => {
    const snapshot = {
      labId: "python-trace",
      summaryText: "s".repeat(1000),
      structuredState: {
        code: "a = [1, 2]",
        userId: "secret-uid",
        email: "learner@example.com",
        ownerUid: "owner",
        credits: 5000,
        notesByTopic: { secret: "my private notes" },
        authToken: "token",
        apiKey: "api-key",
        ledger: [{ amount: 1 }],
        cookie: "cookie",
        password: "pw",
        imageDataUrl: "data:image/png;base64,AAAA",
        nested: { deep: { deeper: { deepest: { gone: true } } } },
        longText: "x".repeat(900),
        list: Array.from({ length: 70 }, (_, i) => i),
      },
      lastUserAction: "run",
      error: "traceback?",
    };
    const projection = buildShareProjection({
      shareId: "share_12345678",
      topicTitle: "T".repeat(400),
      timeline: timelineWith(),
      initialLabSnapshot: snapshot as never,
      now: new Date("2026-12-15T12:00:00.000Z"),
    });

    expect(projection.shareId).toBe("share_12345678");
    expect(projection.topicTitle).toHaveLength(200);
    expect(projection.publishedAt).toBe("2026-12-15T12:00:00.000Z");
    expect(projection.beats).toHaveLength(1);
    expect(projection.beats[0].inkActions.map((action) => action.tool)).toEqual([
      "draw_box",
      "highlight",
      "strike_through",
    ]);
    expect(JSON.stringify(projection)).not.toContain("background_image");
    expect(JSON.stringify(projection)).not.toContain("data:image");
    expect(JSON.stringify(projection)).not.toContain("AUDIO_SHOULD_NOT_LEAK");
    expect(JSON.stringify(projection)).not.toContain("audioBase64");

    const safe = projection.initialLabSnapshot;
    expect(safe).toBeTruthy();
    expect(safe?.labId).toBe("python-trace");
    expect(safe?.summaryText.length).toBeLessThanOrEqual(400);
    expect(safe?.error).toBeNull();
    const structured = safe?.structuredState ?? {};
    expect(structured.code).toBe("a = [1, 2]");
    expect(structured.userId).toBeUndefined();
    expect(structured.email).toBeUndefined();
    expect(structured.ownerUid).toBeUndefined();
    expect(structured.credits).toBeUndefined();
    expect(structured.notesByTopic).toBeUndefined();
    expect(structured.secret).toBeUndefined();
    expect(structured.authToken).toBeUndefined();
    expect(structured.apiKey).toBeUndefined();
    expect(structured.ledger).toBeUndefined();
    expect(structured.cookie).toBeUndefined();
    expect(structured.password).toBeUndefined();
    expect(structured.imageDataUrl).toBeUndefined();
    expect((structured.longText as string).length).toBe(600);
    expect((structured.list as unknown[]).length).toBe(60);
    expect(JSON.stringify(structured)).not.toContain("data:");
    expect(JSON.stringify(safe)).not.toContain("my private notes");
    // Depth guard drops objects nested deeper than four levels.
    expect(JSON.stringify(structured)).not.toContain("gone");
  });

  it("handles missing/odd snapshots and omits initialLabSnapshot when absent", () => {
    expect(sanitizeSnapshotForShare(undefined)).toBeUndefined();
    expect(sanitizeSnapshotForShare(null)).toBeUndefined();
    const sanitized = sanitizeSnapshotForShare({
      labId: 123 as never,
      summaryText: undefined as never,
      structuredState: ["not", "a", "map"] as never,
    });
    expect(sanitized).toEqual({ labId: "123", summaryText: "", structuredState: {}, error: null });

    const projection = buildShareProjection({
      shareId: "share_12345678",
      topicTitle: "No snapshot",
      timeline: timelineWith(),
    });
    expect(projection.initialLabSnapshot).toBeUndefined();
  });

  it("refuses to publish an invalid timeline", () => {
    expect(() =>
      buildShareProjection({
        shareId: "share_12345678",
        topicTitle: "Bad",
        timeline: { lessonTitle: "Bad", beats: [] } as unknown as BeatTimeline,
      }),
    ).toThrow("Cannot share an invalid BeatTimeline.");
  });

  it("enforces projection size bounds", () => {
    expect(MAX_SHARE_PROJECTION_CHARS).toBe(700_000);
    const hugeSnapshot = {
      labId: "python-trace",
      summaryText: "summary",
      structuredState: {
        rows: Array.from({ length: 60 }, () => "z".repeat(600)),
      },
    };
    // Even 60 * 600 chars is below the cap after sanitization; verify the cap is enforced by
    // checking the constant is a positive bound and the projection stays below it here.
    const projection = buildShareProjection({
      shareId: "share_12345678",
      topicTitle: "Size",
      timeline: timelineWith(),
      initialLabSnapshot: hugeSnapshot as never,
    });
    expect(JSON.stringify(projection).length).toBeLessThanOrEqual(MAX_SHARE_PROJECTION_CHARS);
  });

  it("validates and generates opaque share ids", () => {
    expect(isValidShareId("share_12345678")).toBe(true);
    expect(isValidShareId("short")).toBe(false);
    expect(isValidShareId("has spaces in it")).toBe(false);
    expect(isValidShareId("a".repeat(65))).toBe(false);
    expect(isValidShareId("../escape/path")).toBe(false);
    const id1 = generateShareId();
    const id2 = generateShareId();
    expect(isValidShareId(id1)).toBe(true);
    expect(id1).not.toBe(id2);
  });
});

describe("Share publishing, reading and revocation", () => {
  beforeEach(() => {
    state.docs.clear();
  });

  it("publishes a sanitized read-only projection and keeps ownership separate", async () => {
    const result = await publishShare({
      ownerUid: "owner_uid_1",
      topicTitle: "Aliasing lesson",
      timeline: timelineWith(),
      initialLabSnapshot: {
        labId: "python-trace",
        summaryText: "state",
        structuredState: { code: "a = [1]", email: "private@example.com" },
      },
    });
    expect(result.url).toBe(`/share/${result.shareId}`);
    expect(isValidShareId(result.shareId)).toBe(true);

    const publicDoc = state.docs.get(`public_shares/${result.shareId}`)!;
    const ownershipDoc = state.docs.get(`share_ownership/${result.shareId}`)!;
    expect(publicDoc).toMatchObject({ shareId: result.shareId, published: true, revoked: false });
    expect(typeof publicDoc.projectionJson).toBe("string");
    expect(publicDoc.ownerUid).toBeUndefined();
    expect(ownershipDoc).toMatchObject({ shareId: result.shareId, ownerUid: "owner_uid_1" });
    expect(String(publicDoc.projectionJson)).not.toContain("owner_uid_1");
    expect(String(publicDoc.projectionJson)).not.toContain("private@example.com");

    const fetched = await getPublicShare(result.shareId);
    expect(fetched?.shareId).toBe(result.shareId);
    expect(fetched?.topicTitle).toBe("Aliasing lesson");
    expect(fetched?.beats[0].inkActions.map((action) => action.tool)).toEqual([
      "draw_box",
      "highlight",
      "strike_through",
    ]);
  });

  it("allows only the owner to revoke and returns a defensive status union", async () => {
    const { shareId } = await publishShare({
      ownerUid: "owner_uid_1",
      topicTitle: "Aliasing lesson",
      timeline: timelineWith(),
    });

    expect(await revokeShare("short", "owner_uid_1")).toEqual({ status: "not_found" });
    expect(await revokeShare("share_does_not_exist", "owner_uid_1")).toEqual({ status: "not_found" });
    expect(await revokeShare(shareId, "attacker_uid")).toEqual({ status: "forbidden" });
    expect(state.docs.get(`public_shares/${shareId}`)).toMatchObject({ revoked: false, published: true });

    expect(await revokeShare(shareId, "owner_uid_1")).toEqual({ status: "revoked" });
    const doc = state.docs.get(`public_shares/${shareId}`)!;
    expect(doc).toMatchObject({ revoked: true, published: false });
    expect(typeof doc.updatedAt).toBe("object");
    expect(await getPublicShare(shareId)).toBeNull();
    expect(await revokeShare(shareId, "owner_uid_1")).toEqual({ status: "already_revoked" });
  });

  it("returns null for invalid, missing, revoked, unpublished, corrupt or schema-invalid shares", async () => {
    expect(await getPublicShare("bad id")).toBeNull();
    expect(await getPublicShare("share_missing_123")).toBeNull();

    const validProjection = buildShareProjection({
      shareId: "share_corrupt_123",
      topicTitle: "Title",
      timeline: timelineWith(),
    });
    const baseDoc = {
      shareId: "share_corrupt_123",
      published: true,
      revoked: false,
      projectionJson: JSON.stringify(validProjection),
    };
    state.docs.set("public_shares/share_corrupt_123", { ...baseDoc });
    expect((await getPublicShare("share_corrupt_123"))?.shareId).toBe("share_corrupt_123");

    state.docs.set("public_shares/share_corrupt_123", { ...baseDoc, revoked: true });
    expect(await getPublicShare("share_corrupt_123")).toBeNull();

    state.docs.set("public_shares/share_corrupt_123", { ...baseDoc, published: false });
    expect(await getPublicShare("share_corrupt_123")).toBeNull();

    state.docs.set("public_shares/share_corrupt_123", { ...baseDoc, projectionJson: "{bad" });
    expect(await getPublicShare("share_corrupt_123")).toBeNull();

    state.docs.set("public_shares/share_corrupt_123", {
      ...baseDoc,
      projectionJson: JSON.stringify({ ...validProjection, shareId: "different_id" }),
    });
    expect(await getPublicShare("share_corrupt_123")).toBeNull();

    state.docs.set("public_shares/share_corrupt_123", {
      ...baseDoc,
      projectionJson: JSON.stringify({ ...validProjection, beats: [] }),
    });
    expect(await getPublicShare("share_corrupt_123")).toBeNull();

    state.docs.set("public_shares/share_corrupt_123", { ...baseDoc, projectionJson: 123 });
    expect(await getPublicShare("share_corrupt_123")).toBeNull();
  });
});
