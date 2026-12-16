import {
  DependencyEdgeSchema,
  TopicSchema,
  type DependencyEdge,
  type Topic,
} from "../curriculum/schema.ts";

export interface CustomTopicBundle {
  topics: Topic[];
  dependencies: DependencyEdge[];
}

export interface WorkspaceSnapshot {
  notesByTopic: Record<string, string>;
  customTopics: CustomTopicBundle;
}

export interface MergedWorkspace extends WorkspaceSnapshot {
  /** Notes that exist locally but not remotely and should be uploaded. */
  notesToUpload: Record<string, string>;
  /** Custom topics that exist locally but not remotely and should be uploaded. */
  topicsToUpload: CustomTopicBundle;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

/** Extracts custom (non-seed) topics and the edges that connect only custom topics. */
export function extractCustomTopics(
  topics: Topic[],
  dependencies: DependencyEdge[],
  seedTopicIds: ReadonlySet<string>,
): CustomTopicBundle {
  const customTopics = topics.filter((topic) => !seedTopicIds.has(topic.id));
  const customIds = new Set(customTopics.map((topic) => topic.id));
  const customDependencies = dependencies.filter(
    (edge) => customIds.has(edge.topicId) || customIds.has(edge.prerequisiteId),
  );
  return { topics: customTopics, dependencies: customDependencies };
}

/**
 * Deterministic workspace conflict policy:
 * 1. Server state is authoritative when both sides have a note or custom topic.
 * 2. Local content is preserved only when the server has nothing for that key
 *    (or the server note is blank), in which case it is queued for upload.
 * 3. Dependencies are merged by `${prerequisiteId}->${topicId}` and validated.
 */
export function mergeWorkspaceWithRemote(
  local: WorkspaceSnapshot,
  remote: WorkspaceSnapshot,
): MergedWorkspace {
  const notesByTopic: Record<string, string> = {};
  const notesToUpload: Record<string, string> = {};

  for (const [topicId, note] of Object.entries(local.notesByTopic)) {
    if (isNonEmptyString(note)) notesByTopic[topicId] = note.slice(0, 8000);
  }
  for (const [topicId, remoteNote] of Object.entries(remote.notesByTopic)) {
    if (!isNonEmptyString(remoteNote)) continue;
    notesByTopic[topicId] = remoteNote.slice(0, 8000);
    delete notesToUpload[topicId];
  }
  for (const [topicId, note] of Object.entries(local.notesByTopic)) {
    if (!isNonEmptyString(note)) continue;
    if (!isNonEmptyString(remote.notesByTopic[topicId])) {
      notesToUpload[topicId] = note.slice(0, 8000);
    }
  }

  const topicMap = new Map<string, Topic>();
  const edgeMap = new Map<string, DependencyEdge>();
  for (const topic of local.customTopics.topics) topicMap.set(topic.id, topic);
  for (const edge of local.customTopics.dependencies) {
    edgeMap.set(`${edge.prerequisiteId}->${edge.topicId}`, edge);
  }
  const remoteTopicIds = new Set<string>();
  for (const rawTopic of remote.customTopics.topics) {
    const parsed = TopicSchema.safeParse(rawTopic);
    if (!parsed.success) continue;
    remoteTopicIds.add(parsed.data.id);
    topicMap.set(parsed.data.id, parsed.data);
  }
  for (const rawEdge of remote.customTopics.dependencies) {
    const parsed = DependencyEdgeSchema.safeParse(rawEdge);
    if (!parsed.success) continue;
    edgeMap.set(`${parsed.data.prerequisiteId}->${parsed.data.topicId}`, parsed.data);
  }

  const topicsToUpload: CustomTopicBundle = { topics: [], dependencies: [] };
  for (const topic of local.customTopics.topics) {
    if (remoteTopicIds.has(topic.id)) continue;
    const parsed = TopicSchema.safeParse(topic);
    if (!parsed.success) continue;
    topicsToUpload.topics.push(parsed.data);
  }
  const uploadIds = new Set(topicsToUpload.topics.map((t) => t.id));
  for (const edge of local.customTopics.dependencies) {
    if (uploadIds.has(edge.topicId) || uploadIds.has(edge.prerequisiteId)) {
      const parsed = DependencyEdgeSchema.safeParse(edge);
      if (parsed.success) topicsToUpload.dependencies.push(parsed.data);
    }
  }

  return {
    notesByTopic,
    customTopics: {
      topics: Array.from(topicMap.values()),
      dependencies: Array.from(edgeMap.values()),
    },
    notesToUpload,
    topicsToUpload,
  };
}
