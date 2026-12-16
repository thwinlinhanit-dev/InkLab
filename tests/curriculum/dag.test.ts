import { describe, it, expect } from "vitest";
import { importCurriculumBundle, mergeTopicsAndEdges } from "../../src/curriculum/importer.ts";
import {
  computeTopicStatuses,
  findWeakPrerequisites,
  validateDagNoCycles,
  type DependencyEdge,
  type Topic,
  type TopicMasteryRecord,
} from "../../src/curriculum/schema.ts";
import { SEED_DEPENDENCIES, SEED_TOPICS } from "../../src/curriculum/seed/topics.ts";

describe("Curriculum Knowledge Tree DAG", () => {
  it("validates seed DAG has 11 topics and 0 cycles", () => {
    expect(SEED_TOPICS.length).toBe(11);
    const result = validateDagNoCycles(SEED_TOPICS, SEED_DEPENDENCIES);
    expect(result.valid).toBe(true);
    expect(result.cyclePath).toBeUndefined();
  });

  it("detects cycles when a cyclic dependency is introduced", () => {
    const cyclicEdges: DependencyEdge[] = [
      ...SEED_DEPENDENCIES,
      {
        topicId: "py.vars.assignment",
        prerequisiteId: "py.vars.aliasing",
        strength: "hard",
        reason: "Artificial cycle for test",
      },
    ];
    const result = validateDagNoCycles(SEED_TOPICS, cyclicEdges);
    expect(result.valid).toBe(false);
    expect(result.cyclePath).toBeDefined();
  });

  it("computes locked vs unlocked states from hard prerequisites", () => {
    const masteryEmpty: Record<string, TopicMasteryRecord> = {};
    const initialStates = computeTopicStatuses(SEED_TOPICS, SEED_DEPENDENCIES, masteryEmpty);

    const assignmentState = initialStates.find((s) => s.topic.id === "py.vars.assignment");
    const aliasingState = initialStates.find((s) => s.topic.id === "py.vars.aliasing");
    const circleAreaState = initialStates.find((s) => s.topic.id === "math.geo.circle_area");
    const unitCircleState = initialStates.find((s) => s.topic.id === "math.trig.unit_circle");
    const projectileState = initialStates.find((s) => s.topic.id === "sci.phys.projectile_arc");
    const pendulumState = initialStates.find((s) => s.topic.id === "sci.phys.pendulum_energy");

    expect(assignmentState?.status).toBe("unlocked");
    expect(aliasingState?.status).toBe("locked");
    expect(circleAreaState?.status).toBe("unlocked");
    expect(unitCircleState?.status).toBe("locked");
    expect(projectileState?.status).toBe("unlocked");
    expect(pendulumState?.status).toBe("locked");

    const masteryWithAssignment: Record<string, TopicMasteryRecord> = {
      "py.vars.assignment": {
        topicId: "py.vars.assignment",
        status: "mastered",
        evidencePassed: ["step_past_rebinding"],
        failedAssessmentAttempts: 0,
      },
    };
    const updatedStates = computeTopicStatuses(SEED_TOPICS, SEED_DEPENDENCIES, masteryWithAssignment);
    expect(updatedStates.find((s) => s.topic.id === "py.vars.assignment")?.status).toBe("mastered");
    expect(updatedStates.find((s) => s.topic.id === "py.vars.aliasing")?.status).toBe("unlocked");
  });

  it("suggests weak prerequisites for review when learner struggles", () => {
    const weak = findWeakPrerequisites("py.vars.aliasing", SEED_TOPICS, SEED_DEPENDENCIES, {});
    expect(weak.map((t: Topic) => t.id)).toContain("py.vars.assignment");
  });

  it("validates and merges Marble os-taxonomy bundles and rejects cyclic imports", () => {
    const validBundle = {
      topics: [
        {
          id: "py.dicts.counting",
          slug: "python-dict-counting",
          subject: "python" as const,
          type: "conceptual" as const,
          ageRange: [12, 18] as [number, number],
          title: "Dictionary Frequency Map",
          description: "Track counts by key in O(1) lookup.",
          labId: "python-trace" as const,
          initialLabConfig: { code: "counts = [1, 2, 1]\nprint(len(counts))" },
          evidence: ["Inspect dictionary keys on the heap"],
          misconceptions: ["Assuming keys are indexed positionally"],
          assessmentPrompt: "Print length of counts.",
          assessmentCondition: "step_gte:1",
        },
      ],
      dependencies: [
        {
          topicId: "py.dicts.counting",
          prerequisiteId: "py.vars.aliasing",
          strength: "hard" as const,
          reason: "Builds on reference understanding.",
        },
      ],
    };

    const imported = importCurriculumBundle(validBundle, {
      topics: SEED_TOPICS,
      dependencies: SEED_DEPENDENCIES,
    });
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      const merged = mergeTopicsAndEdges(SEED_TOPICS, SEED_DEPENDENCIES, imported.bundle);
      expect(merged.topics.length).toBe(SEED_TOPICS.length + 1);
      expect(merged.edges.length).toBe(SEED_DEPENDENCIES.length + 1);
    }

    const cyclicImport = importCurriculumBundle({
      topics: [
        validBundle.topics[0],
        { ...validBundle.topics[0], id: "py.lists.nested", slug: "nested" },
      ],
      dependencies: [
        { topicId: "py.dicts.counting", prerequisiteId: "py.lists.nested", strength: "hard", reason: "A" },
        { topicId: "py.lists.nested", prerequisiteId: "py.dicts.counting", strength: "hard", reason: "B" },
      ],
    });
    expect(cyclicImport.ok).toBe(false);
  });
});
