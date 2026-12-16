import { describe, it, expect, vi } from "vitest";

vi.mock("firebase/firestore", () => ({
  collection: vi.fn(),
  doc: vi.fn(),
  getDoc: vi.fn(),
  getDocs: vi.fn(),
  serverTimestamp: vi.fn(),
  setDoc: vi.fn(),
  updateDoc: vi.fn(),
}));
vi.mock("../../src/lib/firebase.ts", () => ({ db: {} }));

import {
  extractCustomTopics,
  mergeWorkspaceWithRemote,
  type WorkspaceSnapshot,
} from "../../src/lib/workspace-merge.ts";
import { isValidWorkspaceTopicKey } from "../../src/lib/workspace-sync.ts";
import { SEED_TOPICS } from "../../src/curriculum/seed/topics.ts";
import { TopicSchema, type DependencyEdge, type Topic } from "../../src/curriculum/schema.ts";

function customTopic(id: string, title = `Custom ${id}`): Topic {
  const base = structuredClone(SEED_TOPICS[0]);
  return TopicSchema.parse({
    ...base,
    id,
    slug: id.replace(/\./g, "-"),
    title,
    labId: "general-ink",
    assessmentCondition: "reflection_written",
    initialLabConfig: { reflection: "" },
    quickChecks: undefined,
    sampleQuestion: undefined,
  });
}

function edge(prerequisiteId: string, topicId: string, strength: "hard" | "soft" = "hard"): DependencyEdge {
  return { prerequisiteId, topicId, strength, reason: "test edge" };
}

function emptySnapshot(): WorkspaceSnapshot {
  return { notesByTopic: {}, customTopics: { topics: [], dependencies: [] } };
}

describe("extractCustomTopics", () => {
  it("keeps only non-seed topics and edges touching a custom topic", () => {
    const seed = structuredClone(SEED_TOPICS[0]);
    const c1 = customTopic("custom.one");
    const c2 = customTopic("custom.two");
    const dependencies: DependencyEdge[] = [
      edge(seed.id, c1.id),
      edge(c1.id, c2.id),
      edge(c2.id, seed.id),
      edge(seed.id, SEED_TOPICS[1].id),
    ];
    const result = extractCustomTopics([seed, c1, c2, SEED_TOPICS[1]], dependencies, new Set([seed.id, SEED_TOPICS[1].id]));
    expect(result.topics.map((t) => t.id)).toEqual(["custom.one", "custom.two"]);
    expect(result.dependencies).toHaveLength(3);
    expect(result.dependencies.map((e) => `${e.prerequisiteId}->${e.topicId}`)).toEqual([
      `${seed.id}->custom.one`,
      "custom.one->custom.two",
      `custom.two->${seed.id}`,
    ]);
  });

  it("returns empty bundles when there are no custom topics", () => {
    const seed = structuredClone(SEED_TOPICS[0]);
    expect(extractCustomTopics([seed], [edge(seed.id, seed.id)], new Set([seed.id]))).toEqual({
      topics: [],
      dependencies: [],
    });
  });
});

describe("Workspace merge conflict policy", () => {
  it("lets server state win when both sides have a note, and uploads only local-only notes", () => {
    const local: WorkspaceSnapshot = {
      ...emptySnapshot(),
      notesByTopic: {
        "py.vars.assignment": "local version",
        "py.vars.aliasing": "local only",
        "custom.draft": "local survives blank remote",
        "blank.local": "   ",
      },
    };
    const remote: WorkspaceSnapshot = {
      ...emptySnapshot(),
      notesByTopic: {
        "py.vars.assignment": "server version",
        "py.constants": "remote only",
        "custom.draft": "   ",
        "blank.remote": "",
      },
    };
    const merged = mergeWorkspaceWithRemote(local, remote);
    expect(merged.notesByTopic).toEqual({
      "py.vars.assignment": "server version",
      "py.vars.aliasing": "local only",
      "custom.draft": "local survives blank remote",
      "py.constants": "remote only",
    });
    expect(merged.notesToUpload).toEqual({
      "py.vars.aliasing": "local only",
      "custom.draft": "local survives blank remote",
    });
  });

  it("bounds merged and uploaded notes to 8000 characters", () => {
    const longLocal = "l".repeat(9000);
    const longRemote = "r".repeat(9000);
    const merged = mergeWorkspaceWithRemote(
      { ...emptySnapshot(), notesByTopic: { localOnly: longLocal, shared: longLocal } },
      { ...emptySnapshot(), notesByTopic: { shared: longRemote } },
    );
    expect(merged.notesByTopic.localOnly).toHaveLength(8000);
    expect(merged.notesByTopic.shared).toHaveLength(8000);
    expect(merged.notesByTopic.shared.startsWith("rrrr")).toBe(true);
    expect(merged.notesToUpload.localOnly).toHaveLength(8000);
    expect(merged.notesToUpload.shared).toBeUndefined();
  });

  it("merges custom topics and edges deterministically with server precedence per id", () => {
    const localT1 = customTopic("custom.t1", "Local T1");
    const localT2 = customTopic("custom.t2", "Local T2 old");
    const remoteT2 = customTopic("custom.t2", "Server T2 new");
    const remoteT3 = customTopic("custom.t3", "Server T3");
    const sharedSeed = SEED_TOPICS[0];

    const merged = mergeWorkspaceWithRemote(
      {
        notesByTopic: {},
        customTopics: {
          topics: [localT1, localT2],
          dependencies: [edge(localT1.id, localT2.id), edge(sharedSeed.id, localT1.id, "hard")],
        },
      },
      {
        notesByTopic: {},
        customTopics: {
          topics: [remoteT2, remoteT3, { ...customTopic("custom.invalid"), title: 42 } as unknown as Topic],
          dependencies: [
            edge(localT1.id, localT2.id, "soft"),
            edge(remoteT2.id, remoteT3.id),
            { prerequisiteId: remoteT3.id } as unknown as DependencyEdge,
          ],
        },
      },
    );

    expect(merged.customTopics.topics.map((t) => [t.id, t.title])).toEqual([
      ["custom.t1", "Local T1"],
      ["custom.t2", "Server T2 new"],
      ["custom.t3", "Server T3"],
    ]);
    expect(
      merged.customTopics.dependencies.map((e) => `${e.prerequisiteId}->${e.topicId}:${e.strength}`),
    ).toEqual([
      "custom.t1->custom.t2:soft",
      `${sharedSeed.id}->custom.t1:hard`,
      "custom.t2->custom.t3:hard",
    ]);

    expect(merged.topicsToUpload.topics.map((t) => t.id)).toEqual(["custom.t1"]);
    expect(merged.topicsToUpload.dependencies.map((e) => `${e.prerequisiteId}->${e.topicId}`)).toEqual([
      "custom.t1->custom.t2",
      `${sharedSeed.id}->custom.t1`,
    ]);
  });

  it("returns independent objects for empty snapshots and leaves inputs unchanged", () => {
    const local = { ...emptySnapshot(), notesByTopic: { a: "local" } };
    const remote = { ...emptySnapshot(), notesByTopic: { b: "remote" } };
    const localCopy = structuredClone(local);
    const remoteCopy = structuredClone(remote);
    const merged = mergeWorkspaceWithRemote(local, remote);
    expect(merged.notesByTopic).toEqual({ a: "local", b: "remote" });
    expect(local).toEqual(localCopy);
    expect(remote).toEqual(remoteCopy);
  });

  it("validates workspace note/topic document keys", () => {
    expect(isValidWorkspaceTopicKey("py.vars.assignment")).toBe(true);
    expect(isValidWorkspaceTopicKey("custom_my-topic.v2")).toBe(true);
    expect(isValidWorkspaceTopicKey("a")).toBe(true);
    expect(isValidWorkspaceTopicKey("")).toBe(false);
    expect(isValidWorkspaceTopicKey("a".repeat(129))).toBe(false);
    expect(isValidWorkspaceTopicKey("bad/key")).toBe(false);
    expect(isValidWorkspaceTopicKey("bad key")).toBe(false);
    expect(isValidWorkspaceTopicKey("bad#key")).toBe(false);
    expect(isValidWorkspaceTopicKey("../escape")).toBe(false);
  });
});
