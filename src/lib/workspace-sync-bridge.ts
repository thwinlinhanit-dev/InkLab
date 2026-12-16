import type { DependencyEdge, Topic } from "../curriculum/schema.ts";
import { pushCustomTopicRemote, pushNoteRemote } from "./workspace-sync.ts";

/**
 * Lightweight bridge so the Zustand store can persist notes/custom topics when
 * a verified user is signed in without importing Firebase into the store module.
 */
let activeUserId: string | null = null;
const noteTimers = new Map<string, ReturnType<typeof setTimeout>>();
const pushedTopics = new Set<string>();

export function setWorkspaceSyncUser(userId: string | null): void {
  activeUserId = userId;
  if (!userId) {
    for (const timer of noteTimers.values()) clearTimeout(timer);
    noteTimers.clear();
    pushedTopics.clear();
  }
}

export function getWorkspaceSyncUser(): string | null {
  return activeUserId;
}

export function queueNoteSync(topicId: string, note: string): void {
  const userId = activeUserId;
  if (!userId) return;
  const existingTimer = noteTimers.get(topicId);
  if (existingTimer) clearTimeout(existingTimer);
  const timer = setTimeout(() => {
    noteTimers.delete(topicId);
    pushNoteRemote(userId, topicId, note).catch((error) => {
      console.warn("Note sync skipped:", error instanceof Error ? error.message : error);
    });
  }, 450);
  noteTimers.set(topicId, timer);
}

export function queueCustomTopicsSync(topics: Topic[], dependencies: DependencyEdge[]): void {
  const userId = activeUserId;
  if (!userId) return;
  for (const topic of topics) {
    if (pushedTopics.has(`${userId}:${topic.id}`)) continue;
    pushedTopics.add(`${userId}:${topic.id}`);
    const relatedEdges = dependencies.filter(
      (edge) => edge.topicId === topic.id || edge.prerequisiteId === topic.id,
    );
    pushCustomTopicRemote(userId, topic, relatedEdges).catch((error) => {
      pushedTopics.delete(`${userId}:${topic.id}`);
      console.warn("Custom topic sync skipped:", error instanceof Error ? error.message : error);
    });
  }
}
