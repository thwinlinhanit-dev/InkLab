import { create } from "zustand";
import type { LabStateSnapshot } from "../labs/registry.ts";
import {
  DependencyEdgeSchema,
  TopicSchema,
  validateDagNoCycles,
  type DependencyEdge,
  type Topic,
} from "../curriculum/schema.ts";
import { SEED_DEPENDENCIES, SEED_TOPICS } from "../curriculum/seed/topics.ts";
import { mergeTopicsAndEdges } from "../curriculum/importer.ts";
import {
  queueCustomTopicsSync,
  queueNoteSync,
} from "../lib/workspace-sync-bridge.ts";

const CURRICULUM_STORAGE_KEY = "inklab.personal.curriculum.v1";
const NOTES_STORAGE_KEY = "inklab.personal.notes.v1";
const SEED_TOPIC_IDS = new Set(SEED_TOPICS.map((t) => t.id));

function loadInitialCurriculum(): { topics: Topic[]; dependencies: DependencyEdge[] } {
  if (typeof window === "undefined" || !window.localStorage) {
    return { topics: SEED_TOPICS, dependencies: SEED_DEPENDENCIES };
  }
  try {
    const raw = window.localStorage.getItem(CURRICULUM_STORAGE_KEY);
    if (!raw) return { topics: SEED_TOPICS, dependencies: SEED_DEPENDENCIES };
    const parsed = JSON.parse(raw) as { topics?: unknown[]; dependencies?: unknown[] };
    if (!Array.isArray(parsed.topics) || !Array.isArray(parsed.dependencies)) {
      return { topics: SEED_TOPICS, dependencies: SEED_DEPENDENCIES };
    }
    const validTopics = parsed.topics
      .map((t) => TopicSchema.safeParse(t))
      .filter((r) => r.success)
      .map((r) => r.data);
    const validEdges = parsed.dependencies
      .map((e) => DependencyEdgeSchema.safeParse(e))
      .filter((r) => r.success)
      .map((r) => r.data);

    // Ensure seed topics are always present and merged safely
    const topicMap = new Map<string, Topic>(SEED_TOPICS.map((t) => [t.id, t]));
    for (const t of validTopics) topicMap.set(t.id, t);
    const edgeMap = new Map<string, DependencyEdge>(
      SEED_DEPENDENCIES.map((e) => [`${e.prerequisiteId}->${e.topicId}`, e]),
    );
    for (const e of validEdges) edgeMap.set(`${e.prerequisiteId}->${e.topicId}`, e);

    const topics = Array.from(topicMap.values());
    const dependencies = Array.from(edgeMap.values());
    if (!validateDagNoCycles(topics, dependencies).valid) {
      return { topics: SEED_TOPICS, dependencies: SEED_DEPENDENCIES };
    }
    return { topics, dependencies };
  } catch {
    return { topics: SEED_TOPICS, dependencies: SEED_DEPENDENCIES };
  }
}

function saveCurriculumToStorage(topics: Topic[], dependencies: DependencyEdge[]) {
  if (typeof window === "undefined" || !window.localStorage) return;
  try {
    window.localStorage.setItem(
      CURRICULUM_STORAGE_KEY,
      JSON.stringify({ topics, dependencies }),
    );
  } catch {
    // Ignore storage quota issues
  }
}

function loadInitialNotes(): Record<string, string> {
  if (typeof window === "undefined" || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(NOTES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function saveNotesToStorage(notesByTopic: Record<string, string>) {
  if (typeof window === "undefined" || !window.localStorage) return;
  try {
    window.localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(notesByTopic));
  } catch {
    // Ignore storage quota issues
  }
}

interface LabWorkspaceStore {
  topics: Topic[];
  dependencies: DependencyEdge[];
  activeSnapshot: LabStateSnapshot | null;
  notesByTopic: Record<string, string>;
  setActiveSnapshot: (snapshot: LabStateSnapshot | null) => void;
  setCurriculum: (topics: Topic[], dependencies: DependencyEdge[]) => void;
  resetCurriculum: () => void;
  setTopicNote: (topicId: string, note: string) => void;
  /** Applies merged remote/local workspace state after sign-in sync. */
  applySyncedWorkspace: (payload: {
    notesByTopic?: Record<string, string>;
    customTopics?: { topics: Topic[]; dependencies: DependencyEdge[] };
  }) => void;
}

const initialCurriculum = loadInitialCurriculum();

export const useLabStore = create<LabWorkspaceStore>((set) => ({
  topics: initialCurriculum.topics,
  dependencies: initialCurriculum.dependencies,
  activeSnapshot: null,
  notesByTopic: loadInitialNotes(),
  setActiveSnapshot: (activeSnapshot) => set({ activeSnapshot }),
  setCurriculum: (topics, dependencies) => {
    saveCurriculumToStorage(topics, dependencies);
    set({ topics, dependencies });
    const customTopics = topics.filter((t) => !SEED_TOPIC_IDS.has(t.id));
    if (customTopics.length > 0) {
      queueCustomTopicsSync(customTopics, dependencies);
    }
  },
  resetCurriculum: () => {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.removeItem(CURRICULUM_STORAGE_KEY);
    }
    set({ topics: SEED_TOPICS, dependencies: SEED_DEPENDENCIES });
  },
  setTopicNote: (topicId, note) =>
    set((state) => {
      const bounded = note.slice(0, 8000);
      const next = { ...state.notesByTopic, [topicId]: bounded };
      saveNotesToStorage(next);
      queueNoteSync(topicId, bounded);
      return { notesByTopic: next };
    }),
  applySyncedWorkspace: (payload) =>
    set((state) => {
      let topics = state.topics;
      let dependencies = state.dependencies;
      if (payload.customTopics) {
        const merged = mergeTopicsAndEdges(
          SEED_TOPICS,
          SEED_DEPENDENCIES,
          payload.customTopics,
        );
        topics = merged.topics;
        dependencies = merged.edges;
        saveCurriculumToStorage(topics, dependencies);
      }
      const notesByTopic = payload.notesByTopic
        ? { ...state.notesByTopic, ...payload.notesByTopic }
        : state.notesByTopic;
      if (payload.notesByTopic) saveNotesToStorage(notesByTopic);
      return { ...state, topics, dependencies, notesByTopic };
    }),
}));
