import { z } from "zod";
import {
  DependencyEdgeSchema,
  TopicSchema,
  validateDagNoCycles,
  type DependencyEdge,
  type Topic,
} from "./schema.ts";

export const CurriculumBundleSchema = z.object({
  topics: z.array(TopicSchema).min(1),
  dependencies: z.array(DependencyEdgeSchema),
});

export type CurriculumBundle = z.infer<typeof CurriculumBundleSchema>;

export function importCurriculumBundle(
  rawJson: unknown,
  existingContext?: { topics: Topic[]; dependencies: DependencyEdge[] },
): {
  ok: true;
  bundle: CurriculumBundle;
} | {
  ok: false;
  error: string;
} {
  const parsed = CurriculumBundleSchema.safeParse(rawJson);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return {
      ok: false,
      error: firstIssue
        ? `Invalid curriculum schema at ${firstIssue.path.join(".")}: ${firstIssue.message}`
        : "Invalid curriculum JSON.",
    };
  }

  const combined = existingContext
    ? mergeTopicsAndEdges(existingContext.topics, existingContext.dependencies, parsed.data)
    : { topics: parsed.data.topics, edges: parsed.data.dependencies };

  const dagCheck = validateDagNoCycles(combined.topics, combined.edges);
  if (!dagCheck.valid) {
    return {
      ok: false,
      error: dagCheck.error || "Curriculum dependency graph contains a cycle.",
    };
  }

  return { ok: true, bundle: parsed.data };
}

export function mergeTopicsAndEdges(
  baseTopics: Topic[],
  baseEdges: DependencyEdge[],
  imported: CurriculumBundle,
): { topics: Topic[]; edges: DependencyEdge[] } {
  const topicMap = new Map<string, Topic>();
  for (const t of baseTopics) topicMap.set(t.id, t);
  for (const t of imported.topics) topicMap.set(t.id, t);

  const edgeKey = (e: DependencyEdge) => `${e.prerequisiteId}->${e.topicId}`;
  const edgeMap = new Map<string, DependencyEdge>();
  for (const e of baseEdges) edgeMap.set(edgeKey(e), e);
  for (const e of imported.dependencies) edgeMap.set(edgeKey(e), e);

  return {
    topics: Array.from(topicMap.values()),
    edges: Array.from(edgeMap.values()),
  };
}
