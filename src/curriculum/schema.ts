import { z } from "zod";

export const LAB_IDS = [
  "python-trace",
  "visual-math",
  "physics-motion",
  "electronics-circuit",
  "stats-data",
  "music-theory",
  "economics-sim",
  "general-ink",
  "chemistry-bench",
  "ray-optics",
  "probability-bayes",
  "linear-algebra",
  "genetics",
  "digital-logic",
  "algorithms",
  "sql-query",
] as const;

export const LabIdSchema = z.enum(LAB_IDS);
export type LabId = z.infer<typeof LabIdSchema>;

export const QuickCheckSchema = z.object({
  id: z.string(),
  prompt: z.string(),
  expectedCondition: z.string(),
  hint: z.string(),
});

export const PredictionCheckSchema = z.object({
  question: z.string().min(1).max(400),
  options: z.array(z.string().min(1).max(160)).min(2).max(4),
  correctIndex: z.number().int().min(0).max(3),
  explanation: z.string().max(400).optional(),
});

export const ConceptualCheckSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("multiple-choice"),
    question: z.string().min(1).max(500),
    options: z.array(z.string().min(1).max(300)).min(2).max(5),
    correctIndex: z.number().int().min(0),
    explanation: z.string().max(500).optional(),
  }),
  z.object({
    type: z.literal("short-answer"),
    question: z.string().min(1).max(500),
    rubric: z.string().max(600).optional(),
    sampleAnswer: z.string().max(500).optional(),
  }),
]);

export const TopicSchema = z.object({
  id: z.string(),
  slug: z.string(),
  title: z.string(),
  subject: z.enum(["python", "math", "science", "cs", "general"]),
  type: z.enum(["conceptual", "procedural", "representational"]),
  ageRange: z.tuple([z.number(), z.number()]),
  description: z.string(),
  labId: LabIdSchema,
  initialLabConfig: z.record(z.string(), z.unknown()),
  evidence: z.array(z.string()).min(1),
  misconceptions: z.array(z.string()),
  assessmentPrompt: z.string(),
  assessmentCondition: z.string(),
  quickChecks: z.array(QuickCheckSchema).optional(),
  sampleQuestion: z.string().optional(),
  predictionCheck: PredictionCheckSchema.optional(),
  conceptualCheck: ConceptualCheckSchema.optional(),
});

export const DependencyEdgeSchema = z.object({
  topicId: z.string(),
  prerequisiteId: z.string(),
  strength: z.enum(["hard", "soft"]),
  reason: z.string(),
});

export type QuickCheck = z.infer<typeof QuickCheckSchema>;
export type PredictionCheck = z.infer<typeof PredictionCheckSchema>;
export type ConceptualCheck = z.infer<typeof ConceptualCheckSchema>;
export type Topic = z.infer<typeof TopicSchema>;
export type DependencyEdge = z.infer<typeof DependencyEdgeSchema>;

export type TopicNodeStatus = "mastered" | "unlocked" | "locked";

export interface TopicMasteryRecord {
  topicId: string;
  status: "in_progress" | "mastered";
  evidencePassed: string[];
  failedAssessmentAttempts: number;
  /** ISO-8601 timestamp of when mastery was last verified/refreshed. */
  lastMasteredAt?: string;
  /** ISO-8601 timestamp when the next spaced-repetition refresh is due. */
  nextReviewAt?: string;
  /** Number of successful spaced-repetition refreshes completed. */
  reviewCount?: number;
}

export interface TopicNodeState {
  topic: Topic;
  status: TopicNodeStatus;
  hardPrereqs: DependencyEdge[];
  softPrereqs: DependencyEdge[];
  missingHardPrereqTitles: string[];
  mastery?: TopicMasteryRecord;
}

/**
 * Validates that the curriculum dependency DAG has zero cycles and references valid topic IDs.
 */
export function validateDagNoCycles(
  topics: Topic[],
  edges: DependencyEdge[],
): { valid: boolean; cyclePath?: string[]; error?: string } {
  const topicIds = new Set(topics.map((t) => t.id));
  for (const edge of edges) {
    if (!topicIds.has(edge.topicId)) {
      return { valid: false, error: `Unknown topicId in edge: ${edge.topicId}` };
    }
    if (!topicIds.has(edge.prerequisiteId)) {
      return { valid: false, error: `Unknown prerequisiteId in edge: ${edge.prerequisiteId}` };
    }
    if (edge.topicId === edge.prerequisiteId) {
      return { valid: false, cyclePath: [edge.topicId, edge.prerequisiteId], error: "Self-dependency detected" };
    }
  }

  // Adjacency: prerequisite -> dependent topic
  const adj = new Map<string, string[]>();
  for (const t of topics) adj.set(t.id, []);
  for (const e of edges) {
    adj.get(e.prerequisiteId)?.push(e.topicId);
  }

  const state = new Map<string, "unvisited" | "visiting" | "visited">();
  for (const t of topics) state.set(t.id, "unvisited");

  const stack: string[] = [];

  function dfs(nodeId: string): string[] | null {
    state.set(nodeId, "visiting");
    stack.push(nodeId);
    for (const next of adj.get(nodeId) ?? []) {
      const nextState = state.get(next);
      if (nextState === "visiting") {
        const idx = stack.indexOf(next);
        return [...stack.slice(idx), next];
      }
      if (nextState === "unvisited") {
        const cycle = dfs(next);
        if (cycle) return cycle;
      }
    }
    stack.pop();
    state.set(nodeId, "visited");
    return null;
  }

  for (const t of topics) {
    if (state.get(t.id) === "unvisited") {
      const cycle = dfs(t.id);
      if (cycle) {
        return { valid: false, cyclePath: cycle, error: `Cycle detected: ${cycle.join(" -> ")}` };
      }
    }
  }

  return { valid: true };
}

/**
 * Computes mastered / unlocked / locked status for every topic in the Knowledge Tree.
 */
export function computeTopicStatuses(
  topics: Topic[],
  edges: DependencyEdge[],
  masteryMap: Record<string, TopicMasteryRecord>,
): TopicNodeState[] {
  const topicById = new Map(topics.map((t) => [t.id, t]));

  return topics.map((topic) => {
    const mastery = masteryMap[topic.id];
    const incomingEdges = edges.filter((e) => e.topicId === topic.id);
    const hardPrereqs = incomingEdges.filter((e) => e.strength === "hard");
    const softPrereqs = incomingEdges.filter((e) => e.strength === "soft");

    const missingHard = hardPrereqs.filter(
      (e) => masteryMap[e.prerequisiteId]?.status !== "mastered",
    );

    const missingHardPrereqTitles = missingHard
      .map((e) => topicById.get(e.prerequisiteId)?.title ?? e.prerequisiteId);

    let status: TopicNodeStatus = "unlocked";
    if (mastery?.status === "mastered") {
      status = "mastered";
    } else if (missingHard.length > 0) {
      status = "locked";
    }

    return {
      topic,
      status,
      hardPrereqs,
      softPrereqs,
      missingHardPrereqTitles,
      mastery,
    };
  });
}

/**
 * Finds the next topic the learner can work on: prefers an already-unlocked,
 * not-yet-mastered topic that follows the current topic in the same subject,
 * then any other unlocked topic. Returns null when nothing remains.
 */
export function findNextUnlockedTopic(
  currentTopicId: string,
  topics: Topic[],
  edges: DependencyEdge[],
  masteryMap: Record<string, TopicMasteryRecord>,
): Topic | null {
  const states = computeTopicStatuses(topics, edges, masteryMap);
  const currentIndex = topics.findIndex((t) => t.id === currentTopicId);
  const current = currentIndex >= 0 ? topics[currentIndex] : null;
  const candidates = states.filter(
    (s) => s.status === "unlocked" && s.topic.id !== currentTopicId,
  );
  if (candidates.length === 0) return null;

  // Prefer a direct dependent of the current topic first.
  const dependentIds = new Set(
    edges.filter((e) => e.prerequisiteId === currentTopicId).map((e) => e.topicId),
  );
  const directDependent = candidates.find((s) => dependentIds.has(s.topic.id));
  if (directDependent) return directDependent.topic;

  const sameSubject = current
    ? candidates.find((s) => s.topic.subject === current.subject)
    : undefined;
  return (sameSubject ?? candidates[0]).topic;
}

/**
 * Returns prerequisite topics recommended for review when a learner struggles with a topic's assessment.
 */
export function findWeakPrerequisites(
  topicId: string,
  topics: Topic[],
  edges: DependencyEdge[],
  masteryMap: Record<string, TopicMasteryRecord>,
): Topic[] {
  const topicById = new Map(topics.map((t) => [t.id, t]));
  const prereqEdges = edges.filter((e) => e.topicId === topicId);

  const nonMastered = prereqEdges
    .filter((e) => masteryMap[e.prerequisiteId]?.status !== "mastered")
    .map((e) => topicById.get(e.prerequisiteId))
    .filter((t): t is Topic => Boolean(t));

  if (nonMastered.length > 0) {
    return nonMastered;
  }

  return prereqEdges
    .map((e) => topicById.get(e.prerequisiteId))
    .filter((t): t is Topic => Boolean(t));
}
