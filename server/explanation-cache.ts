import crypto from "node:crypto";
import { BEAT_SCHEMA_VERSION, BeatTimelineSchema, type BeatTimeline } from "../src/engine/beat-schema.ts";
import {
  BEAT_TIMELINE_JSON_SCHEMA,
  EXPLAIN_SYSTEM_INSTRUCTION,
} from "../src/ai/prompts/explain-beats.ts";
import type { LabStateSnapshot } from "../src/labs/registry.ts";
import type { Topic } from "../src/curriculum/schema.ts";

export const EXPLANATION_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const EXPLANATION_CACHE_MEMORY_LIMIT = 64;

/** Trims, collapses whitespace, and lowercases so trivially different asks share a cache entry. */
export function normalizeQuestion(question: string): string {
  return question.trim().replace(/\s+/g, " ").toLowerCase();
}

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map((item) => canonicalJson(item)).join(",")}]`;
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  return `{${keys
    .filter((key) => record[key] !== undefined)
    .map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`)
    .join(",")}}`;
}

/** Hashes only structured lab state (never user ids, emails, or notes). */
export function hashLabState(labSnapshot: Pick<LabStateSnapshot, "structuredState" | "lastUserAction">): string {
  const payload = canonicalJson({
    structuredState: labSnapshot.structuredState ?? {},
    lastUserAction: labSnapshot.lastUserAction ?? null,
  });
  return crypto.createHash("sha256").update(payload).digest("hex").slice(0, 32);
}

export function computePromptVersionFor(params: {
  model: string;
  instruction?: string;
  beatSchemaVersion?: string;
  timelineSchema?: string;
}): string {
  return crypto
    .createHash("sha256")
    .update(
      [
        "explain-v2",
        params.beatSchemaVersion ?? BEAT_SCHEMA_VERSION,
        params.model,
        params.instruction ?? EXPLAIN_SYSTEM_INSTRUCTION,
        params.timelineSchema ?? JSON.stringify(BEAT_TIMELINE_JSON_SCHEMA),
      ].join("\n"),
    )
    .digest("hex")
    .slice(0, 24);
}

export function computePromptVersion(model: string): string {
  return computePromptVersionFor({ model });
}

export function computeExplanationCacheKey(params: {
  topicId: string;
  question: string;
  labSnapshot: Pick<LabStateSnapshot, "structuredState" | "lastUserAction">;
  promptVersion: string;
}): string {
  const raw = [
    params.promptVersion,
    params.topicId,
    normalizeQuestion(params.question),
    hashLabState(params.labSnapshot),
  ].join("|");
  return "explain_" + crypto.createHash("sha256").update(raw).digest("hex").slice(0, 40);
}

function containsImageData(value: unknown): boolean {
  if (typeof value === "string") {
    return value.length > 500 || /^data:image\//i.test(value);
  }
  if (Array.isArray(value)) return value.some(containsImageData);
  if (value && typeof value === "object") {
    return Object.values(value as Record<string, unknown>).some(containsImageData);
  }
  return false;
}

/**
 * Cache scope: only common default-state explanations — a topic's sample
 * question or a "Test misconception" pill — are written to the shared cache.
 * Requests with learner-specific lab state or an uploaded image stay uncached.
 */
export function isCacheableExplainRequest(params: {
  topic: Pick<Topic, "sampleQuestion" | "misconceptions">;
  question: string;
  labSnapshot: Pick<LabStateSnapshot, "structuredState" | "lastUserAction">;
  imageAttached?: boolean;
}): boolean {
  if (params.imageAttached) return false;
  const normalized = normalizeQuestion(params.question);
  if (!normalized || normalized.length > 500) return false;

  const candidates: string[] = [];
  if (params.topic.sampleQuestion) candidates.push(normalizeQuestion(params.topic.sampleQuestion));
  for (const misconception of params.topic.misconceptions ?? []) {
    candidates.push(normalizeQuestion(`Why is "${misconception}" a misconception here?`));
  }
  if (!candidates.includes(normalized)) return false;

  const action = (params.labSnapshot.lastUserAction ?? "").toLowerCase();
  const isDefaultAction =
    action === "" ||
    action === "loaded_topic" ||
    action === "initial" ||
    action === "mount" ||
    action === "idle";
  if (!isDefaultAction) return false;
  return !containsImageData(params.labSnapshot.structuredState ?? {});
}

/** Re-validates cached timelines against the current schema before serving them. */
export function parseCachedTimeline(raw: unknown): BeatTimeline | null {
  let candidate: unknown = raw;
  if (typeof raw === "string") {
    try {
      candidate = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  const parsed = BeatTimelineSchema.safeParse(candidate);
  return parsed.success ? parsed.data : null;
}

export interface ExplanationCacheRemote {
  get(key: string): Promise<{ payload: string; expiresAtMs: number } | null>;
  set(key: string, payload: string, expiresAt: Date): Promise<void>;
}

interface MemoryEntry {
  payload: string;
  expiresAtMs: number;
}

/**
 * Two-tier cache: always-fast in-memory map plus an optional Firestore-backed
 * remote tier. Remote failures are swallowed so AI generation still works when
 * server Firestore credentials are unavailable.
 */
export function createExplanationCache(options: {
  remote?: ExplanationCacheRemote | null;
  now?: () => number;
  ttlMs?: number;
  memoryLimit?: number;
} = {}) {
  const now = options.now ?? (() => Date.now());
  const ttlMs = options.ttlMs ?? EXPLANATION_CACHE_TTL_MS;
  const memoryLimit = options.memoryLimit ?? EXPLANATION_CACHE_MEMORY_LIMIT;
  const memory = new Map<string, MemoryEntry>();
  const remote = options.remote ?? null;

  function setMemory(key: string, entry: MemoryEntry) {
    if (memory.has(key)) memory.delete(key);
    memory.set(key, entry);
    while (memory.size > memoryLimit) {
      const oldest = memory.keys().next().value;
      if (oldest === undefined) break;
      memory.delete(oldest);
    }
  }

  return {
    async get(key: string): Promise<BeatTimeline | null> {
      const local = memory.get(key);
      if (local) {
        if (local.expiresAtMs > now()) {
          const parsed = parseCachedTimeline(local.payload);
          if (parsed) return parsed;
        }
        memory.delete(key);
      }
      if (!remote) return null;
      try {
        const remoteEntry = await remote.get(key);
        if (!remoteEntry || remoteEntry.expiresAtMs <= now()) return null;
        const parsed = parseCachedTimeline(remoteEntry.payload);
        if (!parsed) return null;
        setMemory(key, { payload: remoteEntry.payload, expiresAtMs: remoteEntry.expiresAtMs });
        return parsed;
      } catch {
        return null;
      }
    },
    async set(key: string, timeline: BeatTimeline): Promise<void> {
      // Never cache something the current schema would reject.
      const validated = parseCachedTimeline(timeline);
      if (!validated) return;
      const payload = JSON.stringify(validated);
      const expiresAtMs = now() + ttlMs;
      setMemory(key, { payload, expiresAtMs });
      if (!remote) return;
      try {
        await remote.set(key, payload, new Date(expiresAtMs));
      } catch {
        // In-memory tier still serves this instance.
      }
    },
    clear() {
      memory.clear();
    },
    size() {
      return memory.size;
    },
  };
}

export type ExplanationCache = ReturnType<typeof createExplanationCache>;
