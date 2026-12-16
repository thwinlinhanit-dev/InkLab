import {
  collection,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import {
  DependencyEdgeSchema,
  TopicSchema,
  type DependencyEdge,
  type Topic,
} from "../curriculum/schema.ts";
import { db } from "./firebase.ts";
import type { CustomTopicBundle, WorkspaceSnapshot } from "./workspace-merge.ts";

const NOTE_MAX_CHARS = 8000;
const MAX_CUSTOM_TOPICS = 200;

export function isValidWorkspaceTopicKey(topicId: string): boolean {
  return /^[A-Za-z0-9_.-]{1,128}$/.test(topicId);
}

export async function loadRemoteWorkspace(userId: string): Promise<WorkspaceSnapshot> {
  const notesByTopic: Record<string, string> = {};
  const customTopics: CustomTopicBundle = { topics: [], dependencies: [] };

  const notesSnap = await getDocs(collection(db, "users", userId, "notes"));
  notesSnap.forEach((d) => {
    const data = d.data();
    if (typeof data.note === "string" && data.note.trim().length > 0) {
      notesByTopic[d.id] = data.note.slice(0, NOTE_MAX_CHARS);
    }
  });

  const topicsSnap = await getDocs(collection(db, "users", userId, "custom_topics"));
  const edgeMap = new Map<string, DependencyEdge>();
  topicsSnap.forEach((d) => {
    const data = d.data();
    const parsedTopic = TopicSchema.safeParse(data.topic);
    if (!parsedTopic.success) return;
    customTopics.topics.push(parsedTopic.data);
    if (Array.isArray(data.dependencies)) {
      for (const rawEdge of data.dependencies.slice(0, 10)) {
        const parsedEdge = DependencyEdgeSchema.safeParse(rawEdge);
        if (parsedEdge.success) {
          edgeMap.set(`${parsedEdge.data.prerequisiteId}->${parsedEdge.data.topicId}`, parsedEdge.data);
        }
      }
    }
  });
  customTopics.dependencies = Array.from(edgeMap.values());
  customTopics.topics = customTopics.topics.slice(0, MAX_CUSTOM_TOPICS);
  return { notesByTopic, customTopics };
}

export async function pushNoteRemote(
  userId: string,
  topicId: string,
  note: string,
): Promise<void> {
  if (!isValidWorkspaceTopicKey(topicId)) return;
  const boundedNote = note.slice(0, NOTE_MAX_CHARS);
  const ref = doc(db, "users", userId, "notes", topicId);
  const existing = await getDoc(ref);
  if (existing.exists()) {
    await updateDoc(ref, { note: boundedNote, updatedAt: serverTimestamp() });
  } else {
    await setDoc(ref, {
      userId,
      topicId,
      note: boundedNote,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
}

export async function pushCustomTopicRemote(
  userId: string,
  topic: Topic,
  dependencies: DependencyEdge[],
): Promise<void> {
  if (!isValidWorkspaceTopicKey(topic.id)) return;
  const parsedTopic = TopicSchema.safeParse(topic);
  if (!parsedTopic.success) return;
  const cleanTopic = parsedTopic.data;
  const cleanDeps: DependencyEdge[] = [];
  for (const rawEdge of dependencies.slice(0, 10)) {
    const parsedEdge = DependencyEdgeSchema.safeParse(rawEdge);
    if (parsedEdge.success) cleanDeps.push(parsedEdge.data);
  }
  if (JSON.stringify(cleanTopic).length > 120_000) return;

  const ref = doc(db, "users", userId, "custom_topics", topic.id);
  const existing = await getDoc(ref);
  if (existing.exists()) {
    await updateDoc(ref, {
      topic: cleanTopic,
      dependencies: cleanDeps,
      updatedAt: serverTimestamp(),
    });
  } else {
    await setDoc(ref, {
      userId,
      topicId: topic.id,
      topic: cleanTopic,
      dependencies: cleanDeps,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
}
