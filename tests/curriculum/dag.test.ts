import { describe, it, expect } from "vitest";
import { importCurriculumBundle, mergeTopicsAndEdges } from "../../src/curriculum/importer.ts";
import {
  LAB_IDS,
  computeTopicStatuses,
  findWeakPrerequisites,
  validateDagNoCycles,
  type DependencyEdge,
  type Topic,
  type TopicMasteryRecord,
} from "../../src/curriculum/schema.ts";
import { SEED_DEPENDENCIES, SEED_TOPICS } from "../../src/curriculum/seed/topics.ts";
import { validateConditionForLab } from "../../src/labs/condition-catalog.ts";

describe("Curriculum Knowledge Tree DAG", () => {
  it("validates seed DAG has 79 topics and 0 cycles", () => {
    expect(SEED_TOPICS.length).toBe(79);
    expect(SEED_DEPENDENCIES.length).toBe(67);
    const result = validateDagNoCycles(SEED_TOPICS, SEED_DEPENDENCIES);
    expect(result.valid).toBe(true);
    expect(result.cyclePath).toBeUndefined();
  });

  it("validates every seed topic condition, quick check, and lab coverage", () => {
    for (const topic of SEED_TOPICS) {
      expect(topic.labId).toBeTruthy();
      expect(LAB_IDS).toContain(topic.labId);
      const assessment = validateConditionForLab(topic.labId, topic.assessmentCondition);
      expect(
        assessment.valid,
        `${topic.id}: unknown=[${assessment.unknownVerbs.join(", ")}] malformed=[${assessment.malformedAtoms.join(", ")}]`,
      ).toBe(true);
      for (const check of topic.quickChecks ?? []) {
        const valid = validateConditionForLab(topic.labId, check.expectedCondition);
        expect(
          valid.valid,
          `${topic.id} quickCheck ${check.id}: unknown=[${valid.unknownVerbs.join(", ")}] malformed=[${valid.malformedAtoms.join(", ")}]`,
        ).toBe(true);
      }
    }

    const specializedLabs = LAB_IDS.filter((labId) => labId !== "general-ink");
    expect(specializedLabs.length).toBe(15);
    for (const labId of specializedLabs) {
      const count = SEED_TOPICS.filter((topic) => topic.labId === labId).length;
      expect(count, `${labId} has at least 3 seed topics`).toBeGreaterThanOrEqual(3);
    }
    expect(SEED_TOPICS.filter((topic) => topic.labId === "general-ink")).toHaveLength(2);

    const newTopicIds = [
      "chem.solutions.dilution",
      "chem.acids.strong_ph",
      "chem.acids.titration",
      "phys.optics.thin_lens",
      "phys.optics.magnifier",
      "math.prob.bayes_rare",
      "math.prob.simulation_convergence",
      "elec.dc.ohm_law",
      "stats.normal.empirical_tail",
      "music.intervals.perfect_fifth",
      "econ.markets.supply_demand",
      "math.linalg.shear",
      "math.linalg.eigenvalues",
      "bio.genetics.punnett_monohybrid",
      "bio.genetics.pedigree_recessive",
      "py.lists.copy_method",
      "py.loops.range_sum",
      "py.functions.call_frame",
      "math.calc.riemann_sum",
      "math.calc.tangent_slope",
      "math.circle.radius_scaling",
      "sci.phys.elastic_collision",
      "sci.phys.inelastic_collision",
      "sci.phys.oblique_collision_2d",
      "elec.dc.parallel_current",
      "elec.dc.closed_switch",
      "elec.logic.half_adder",
      "stats.normal.empirical_rule_68",
      "stats.normal.shifted_normal",
      "stats.regression.least_squares",
      "music.triads.major_triad",
      "music.triads.minor_triad",
      "music.progressions.i_iv_v_i",
      "econ.markets.demand_increase",
      "econ.markets.supply_increase",
      "econ.games.prisoners_dilemma",
      "chem.acids.strong_base_ph",
      "chem.solutions.dilution_factor_20",
      "chem.titration.equivalence_point",
      "phys.optics.concave_virtual",
      "phys.optics.magnified_real_image",
      "phys.optics.object_at_focus",
      "math.prob.base_rate_neglect",
      "math.prob.high_specificity",
      "math.prob.simulation_posterior",
      "math.linalg.rotation_90",
      "math.linalg.projection_rank1",
      "math.linalg.composition_order",
      "bio.genetics.testcross_heterozygote",
      "bio.genetics.autosomal_dominant_cross",
      "bio.genetics.simulated_offspring",
      "cs.logic.xor_gates",
      "cs.logic.half_adder",
      "cs.logic.nand_xor",
      "cs.algo.binary_search",
      "cs.algo.bubble_sort",
      "cs.algo.bfs",
      "cs.sql.filter_sort",
      "cs.sql.join",
      "cs.sql.group_having",
      "gen.reflection.own_words",
      "gen.annotation.image",
      "cs.logic.truth_table_full",
      "cs.algo.complexity_tokens",
      "cs.sql.having_vs_where",
      "stats.regression.outlier_effect",
      "stats.regression.correlation_strength",
      "stats.normal.tail_symmetry",
    ];
    for (const id of newTopicIds) {
      const topic = SEED_TOPICS.find((item) => item.id === id);
      expect(topic, id).toBeDefined();
      expect(topic?.predictionCheck, `${id} predictionCheck`).toBeDefined();
      expect(topic?.conceptualCheck?.type, `${id} conceptualCheck`).toBe("multiple-choice");
    }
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
