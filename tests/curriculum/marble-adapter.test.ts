import { describe, it, expect } from "vitest";
import {
  RawMarbleTopicSchema,
  adaptMarbleTaxonomy,
  adaptMarbleTaxonomyOrThrow,
  adaptMarbleTopic,
  getMarbleLabDefaults,
  mapMarbleSubject,
  mapMarbleSubjectToLab,
} from "../../src/curriculum/marble-adapter.ts";
import { CurriculumBundleSchema } from "../../src/curriculum/importer.ts";
import { LAB_IDS, validateDagNoCycles, type LabId } from "../../src/curriculum/schema.ts";
import { validateConditionForLab } from "../../src/labs/condition-catalog.ts";

const ALL_LABS: LabId[] = [...LAB_IDS];

describe("Marble subject mapping", () => {
  it("maps os-taxonomy subjects onto specialized labs and falls back to general-ink", () => {
    expect(mapMarbleSubjectToLab("Mathematics")).toBe("visual-math");
    expect(mapMarbleSubjectToLab("Math")).toBe("visual-math");
    expect(mapMarbleSubjectToLab("Mathematics", "Probability", "Bayes' theorem")).toBe("probability-bayes");
    expect(mapMarbleSubjectToLab("Math", "Statistics", "Conditional probability")).toBe("probability-bayes");
    expect(mapMarbleSubjectToLab("Mathematics", "Linear Algebra", "Eigenvectors and determinants")).toBe(
      "linear-algebra",
    );
    expect(mapMarbleSubjectToLab("Math", "Matrices", "Matrix transformation composition")).toBe(
      "linear-algebra",
    );
    expect(mapMarbleSubjectToLab("Computing")).toBe("python-trace");
    expect(mapMarbleSubjectToLab("Computer Science")).toBe("python-trace");
    expect(mapMarbleSubjectToLab("Computing", "Digital Logic", "XOR gates and truth tables")).toBe("digital-logic");
    expect(mapMarbleSubjectToLab("Computer Science", "Boolean Logic", "NAND gates")).toBe("digital-logic");
    expect(mapMarbleSubjectToLab("Computing", "Algorithms", "Binary search and Big-O")).toBe("algorithms");
    expect(mapMarbleSubjectToLab("CS", "Data Structures", "Breadth-first search")).toBe("algorithms");
    expect(mapMarbleSubjectToLab("Computing", "Databases", "SQL joins and GROUP BY")).toBe("sql-query");
    expect(mapMarbleSubjectToLab("Computer Science", "SQL", "SELECT query")).toBe("sql-query");
    expect(mapMarbleSubjectToLab("Physics")).toBe("physics-motion");
    expect(mapMarbleSubjectToLab("Science", "Physics / Forces", "Newton's laws")).toBe("physics-motion");
    expect(mapMarbleSubjectToLab("Science", "Electricity", "Circuits")).toBe("electronics-circuit");
    expect(mapMarbleSubjectToLab("Physics", "Electricity", "Ohm's law")).toBe("electronics-circuit");
    expect(mapMarbleSubjectToLab("Science", "Optics", "Thin lens image formation")).toBe("ray-optics");
    expect(mapMarbleSubjectToLab("Physics", "Optics", "Lenses")).toBe("ray-optics");
    expect(mapMarbleSubjectToLab("Science", "Chemistry", "Molarity and dilution")).toBe("chemistry-bench");
    expect(mapMarbleSubjectToLab("Science", "Acids and Bases", "pH scale")).toBe("chemistry-bench");
    expect(mapMarbleSubjectToLab("Science", "Biology", "Cells")).toBe("general-ink");
    expect(mapMarbleSubjectToLab("Science", "Genetics", "Punnett square and pedigree")).toBe("genetics");
    expect(mapMarbleSubjectToLab("Biology", "Heredity", "Monohybrid cross")).toBe("genetics");
    expect(mapMarbleSubjectToLab("History", "World War II", "Causes")).toBe("general-ink");
    expect(mapMarbleSubjectToLab("Music", "Theory", "Intervals")).toBe("general-ink");
    expect(mapMarbleSubjectToLab("")).toBe("general-ink");
    expect(mapMarbleSubjectToLab(undefined, undefined, undefined)).toBe("general-ink");
    expect(mapMarbleSubjectToLab(null, 42, {})).toBe("general-ink");
  });

  it("maps raw subjects onto TopicSchema subject enum values", () => {
    expect(mapMarbleSubject("Mathematics")).toBe("math");
    expect(mapMarbleSubject("Computing")).toBe("cs");
    expect(mapMarbleSubject("Python")).toBe("python");
    expect(mapMarbleSubject("Physics")).toBe("science");
    expect(mapMarbleSubject("Biology")).toBe("science");
    expect(mapMarbleSubject("History")).toBe("general");
    expect(mapMarbleSubject(undefined)).toBe("general");
    expect(mapMarbleSubject("")).toBe("general");
  });

  it("provides valid, lab-appropriate defaults for every lab in LAB_IDS", () => {
    for (const labId of ALL_LABS) {
      const defaults = getMarbleLabDefaults(labId);
      expect(defaults.initialLabConfig).toBeTypeOf("object");
      expect(Object.keys(defaults.initialLabConfig).length).toBeGreaterThan(0);
      expect(validateConditionForLab(labId, defaults.assessmentCondition).valid).toBe(true);
      expect(defaults.quickChecks.length).toBeGreaterThan(0);
      for (const check of defaults.quickChecks) {
        expect(validateConditionForLab(labId, check.expectedCondition).valid).toBe(true);
        expect(check.id.length).toBeGreaterThan(0);
        expect(check.prompt.length).toBeGreaterThan(0);
        expect(check.hint.length).toBeGreaterThan(0);
      }
    }
  });

  it("falls back to python-trace for an unknown lab default key", () => {
    const defaults = getMarbleLabDefaults("unknown-lab" as LabId);
    expect(defaults.initialLabConfig.code).toContain("print(x)");
    expect(validateConditionForLab("python-trace", defaults.assessmentCondition).valid).toBe(true);
  });
});

describe("adaptMarbleTopic", () => {
  it("adapts a raw topic while preserving id and slug and generating required fields", () => {
    const raw = {
      id: "mt_fractions",
      name: "Equivalent {{name}} Fractions",
      subject: "Mathematics",
      domain: "Number",
      description: "Recognize fractions that name the same value.",
      type: "PROCEDURAL",
      slug: "equiv-fractions",
      ageRange: [18, 8],
      evidence: ["  Compare 1/2 and 2/4.  ", "", "Use a number line."],
      misconceptions: ["Bigger denominators mean bigger fractions."],
      assessmentPrompt: "Make slices match the same area.",
    };
    const topic = adaptMarbleTopic(raw)!;
    expect(topic.id).toBe("mt_fractions");
    expect(topic.slug).toBe("equiv-fractions");
    expect(topic.title).toBe("Equivalent the learner Fractions");
    expect(topic.subject).toBe("math");
    expect(topic.type).toBe("procedural");
    expect(topic.ageRange).toEqual([8, 18]);
    expect(topic.labId).toBe("visual-math");
    expect(topic.evidence).toEqual(["Compare 1/2 and 2/4.", "Use a number line."]);
    expect(topic.misconceptions).toEqual(["Bigger denominators mean bigger fractions."]);
    expect(topic.assessmentPrompt).toBe("Make slices match the same area.");
    expect(validateConditionForLab(topic.labId, topic.assessmentCondition).valid).toBe(true);
    expect(topic.quickChecks?.length).toBeGreaterThan(0);
    for (const check of topic.quickChecks ?? []) {
      expect(validateConditionForLab(topic.labId, check.expectedCondition).valid).toBe(true);
    }
    expect(topic.conceptualCheck).toMatchObject({ type: "multiple-choice", correctIndex: 0 });
    expect(topic.sampleQuestion).toContain("Equivalent the learner Fractions");
  });

  it("fills deterministic defaults for missing metadata and clamps age ranges", () => {
    const topic = adaptMarbleTopic({ id: "mt_minimal" })!;
    expect(topic.title).toBe("Untitled Marble Topic mt_minimal");
    expect(topic.slug).toBe("untitled-marble-topic-mt-minimal");
    expect(topic.subject).toBe("general");
    expect(topic.labId).toBe("general-ink");
    expect(topic.type).toBe("conceptual");
    expect(topic.ageRange).toEqual([8, 18]);
    expect(topic.description.length).toBeGreaterThan(0);
    expect(topic.evidence.length).toBeGreaterThanOrEqual(1);
    expect(topic.misconceptions.length).toBeGreaterThanOrEqual(1);
    expect(topic.assessmentPrompt.length).toBeGreaterThan(0);
    expect(validateConditionForLab(topic.labId, topic.assessmentCondition).valid).toBe(true);
    expect(topic.quickChecks && topic.quickChecks.length > 0).toBe(true);
    expect(topic.conceptualCheck?.type).toBe("multiple-choice");

    const clampLow = adaptMarbleTopic({ id: "mt_age", ageRangeStart: 1, ageRangeEnd: 130 })!;
    expect(clampLow.ageRange).toEqual([3, 99]);
    const startOnly = adaptMarbleTopic({ id: "mt_age2", ageRangeStart: 5 })!;
    expect(startOnly.ageRange).toEqual([5, 18]);
  });

  it("returns null only for unusable entries", () => {
    expect(adaptMarbleTopic(null)).toBeNull();
    expect(adaptMarbleTopic("string")).toBeNull();
    expect(adaptMarbleTopic([])).toBeNull();
    expect(adaptMarbleTopic({ name: "No id" })).toBeNull();
    expect(adaptMarbleTopic({ id: "   ", name: "Blank id" })).toBeNull();
    expect(adaptMarbleTopic({ id: 123 })).toBeNull();
  });

  it("deduplicates colliding slugs deterministically using a hash suffix", () => {
    const registry = new Map<string, string>();
    const first = adaptMarbleTopic({ id: "mt_a", name: "Variables", subject: "Computing" }, { slugRegistry: registry })!;
    const second = adaptMarbleTopic({ id: "mt_b", name: "Variables", subject: "Computing" }, { slugRegistry: registry })!;
    const repeat = adaptMarbleTopic({ id: "mt_a", name: "Variables", subject: "Computing" }, { slugRegistry: registry })!;
    expect(first.slug).toBe("variables");
    expect(second.slug).not.toBe(first.slug);
    expect(second.slug.startsWith("variables-")).toBe(true);
    expect(second.slug.length).toBeLessThanOrEqual(100);
    expect(repeat.slug).toBe(first.slug);
    // Same input always yields the same deduplicated slug.
    const registryAgain = new Map<string, string>();
    adaptMarbleTopic({ id: "mt_a", name: "Variables" }, { slugRegistry: registryAgain });
    expect(adaptMarbleTopic({ id: "mt_b", name: "Variables" }, { slugRegistry: registryAgain })!.slug).toBe(second.slug);
  });

  it("accepts extra raw properties through the runtime guard", () => {
    expect(RawMarbleTopicSchema.safeParse({ id: "mt_1", extra: true }).success).toBe(true);
    expect(RawMarbleTopicSchema.safeParse({ name: "no id" }).success).toBe(false);
  });
});

describe("adaptMarbleTaxonomy", () => {
  const topics = [
    { id: "mt_a", name: "Adding", subject: "Mathematics", type: "PROCEDURAL" },
    { id: "mt_b", name: "Subtracting", subject: "Mathematics", type: "PROCEDURAL" },
    { id: "mt_c", name: "Loops", subject: "Computing" },
    { id: "mt_d", name: "Cells", subject: "Science", domain: "Biology" },
  ];

  it("adapts document-shaped and bare-array payloads into a valid DAG bundle", () => {
    const deps = [
      { prerequisiteId: "mt_a", topicId: "mt_b", strength: "hard", reason: "Adding comes first." },
      { prerequisiteId: "mt_a", topicId: "mt_b", strength: "soft" },
      { prerequisiteId: "mt_c", topicId: "mt_c" },
      { prerequisiteId: "mt_a", topicId: "mt_missing" },
    ];
    const result = adaptMarbleTaxonomy({ topics }, { dependencies: deps });
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("expected adaptation to succeed");
    expect(result.bundle.topics.map((t) => t.id)).toEqual(["mt_a", "mt_b", "mt_c", "mt_d"]);
    expect(result.bundle.topics.map((t) => t.labId)).toEqual([
      "visual-math",
      "visual-math",
      "python-trace",
      "general-ink",
    ]);
    // Duplicate edge keeps the last value; self/out-of-bundle edges are dropped with warnings.
    expect(result.bundle.dependencies).toHaveLength(1);
    expect(result.bundle.dependencies[0]).toMatchObject({
      prerequisiteId: "mt_a",
      topicId: "mt_b",
      strength: "soft",
      reason: "Prerequisite relationship from the Marble taxonomy.",
    });
    expect(result.warnings.some((w) => w.includes("Skipped self-dependency"))).toBe(true);
    expect(result.warnings.some((w) => w.includes("outside the imported bundle"))).toBe(true);
    expect(CurriculumBundleSchema.safeParse(result.bundle).success).toBe(true);
    expect(validateDagNoCycles(result.bundle.topics, result.bundle.dependencies).valid).toBe(true);

    const bare = adaptMarbleTaxonomy(topics, deps);
    expect(bare.ok).toBe(true);
  });

  it("deduplicates topic ids, skips invalid entries, and emits warnings", () => {
    const result = adaptMarbleTaxonomy(
      [topics[0], topics[0], { name: "No id" }, null, topics[2]],
      [],
    );
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("expected success");
    expect(result.bundle.topics.map((t) => t.id)).toEqual(["mt_a", "mt_c"]);
    expect(result.warnings.some((w) => w.includes("Skipped topic at index 0") === false && w.includes("Skipped topic"))).toBe(true);
    expect(result.warnings.filter((w) => w.includes("Skipped duplicate topic id"))).toHaveLength(1);
  });

  it("reports malformed dependency entries as warnings without crashing", () => {
    const result = adaptMarbleTaxonomy(topics, [
      null,
      "nope",
      { topicId: "mt_b" },
      { topicId: "", prerequisiteId: "mt_a" },
    ]);
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("expected success");
    expect(result.bundle.dependencies).toEqual([]);
    expect(result.warnings).toHaveLength(4);
  });

  it("rejects cycles and returns a structured failure", () => {
    const cyclic = adaptMarbleTaxonomy(topics.slice(0, 2), [
      { prerequisiteId: "mt_a", topicId: "mt_b" },
      { prerequisiteId: "mt_b", topicId: "mt_a" },
    ]);
    expect(cyclic.ok).toBe(false);
    if (cyclic.ok) throw new Error("expected cycle failure");
    expect(cyclic.error.toLowerCase()).toContain("cycle");
    expect(() =>
      adaptMarbleTaxonomyOrThrow(topics.slice(0, 2), [
        { prerequisiteId: "mt_a", topicId: "mt_b" },
        { prerequisiteId: "mt_b", topicId: "mt_a" },
      ]),
    ).toThrow(/cycle/i);
  });

  it("returns structured failures for invalid top-level payload shapes or empty topic lists", () => {
    expect(adaptMarbleTaxonomy(null, [])).toMatchObject({
      ok: false,
      error: expect.stringContaining("topics.json"),
    });
    expect(adaptMarbleTaxonomy({ topics }, "not-an-array")).toMatchObject({
      ok: false,
      error: expect.stringContaining("dependencies.json"),
    });
    expect(adaptMarbleTaxonomy([], [])).toMatchObject({
      ok: false,
      error: expect.stringContaining("No valid Marble topics"),
    });
    expect(adaptMarbleTaxonomy([{ name: "no id" }], [])).toMatchObject({ ok: false });
    expect(() => adaptMarbleTaxonomyOrThrow([], [])).toThrow();
  });
});
