import { z } from "zod";
import { validateConditionForLab } from "../labs/condition-catalog.ts";
import { CurriculumBundleSchema, type CurriculumBundle } from "./importer.ts";
import {
  validateDagNoCycles,
  type DependencyEdge,
  type LabId,
  type QuickCheck,
  type Topic,
} from "./schema.ts";

/**
 * Adapter for the raw `withmarbleapp/os-taxonomy` dataset
 * (`data/topics.json` + `data/dependencies.json`).
 *
 * Marble ships a large, flat A2 taxonomy (`mt_*` ids, subject/domain strings,
 * CONCEPTUAL/PROCEDURAL/... types) with no InkLab lab or condition metadata.
 * This module maps every raw topic onto one of InkLab's deterministic labs,
 * generates a safe default `initialLabConfig` + `quickChecks` +
 * `assessmentCondition` whose verbs are recognized by the target lab, and
 * returns a `CurriculumBundle` that satisfies `CurriculumBundleSchema` and
 * `validateDagNoCycles`.
 *
 * Unmapped or missing subject metadata deterministically falls back to
 * `general-ink` so a partial upstream export never crashes the import.
 */

export interface MarbleAdaptationSuccess {
  ok: true;
  bundle: CurriculumBundle;
  warnings: string[];
}

export interface MarbleAdaptationFailure {
  ok: false;
  error: string;
  warnings: string[];
}

export type MarbleAdaptationResult = MarbleAdaptationSuccess | MarbleAdaptationFailure;

const DEFAULT_AGE_RANGE: [number, number] = [8, 18];
const MAX_TOPIC_EVIDENCE = 8;
const MAX_TEXT_LEN = 1200;

function stableHash(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash * 31 + input.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

function cleanText(value: unknown, maxLen = MAX_TEXT_LEN): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/\{\{\s*name\s*\}\}/gi, "the learner")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-")
    .slice(0, 90);
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function extractRawList(raw: unknown, keys: string[]): unknown[] | null {
  if (Array.isArray(raw)) return raw;
  const obj = asRecord(raw);
  if (!obj) return null;
  for (const key of keys) {
    if (Array.isArray(obj[key])) return obj[key] as unknown[];
  }
  return null;
}

/**
 * Maps a Marble subject/domain pair to an InkLab lab. Only Mathematics,
 * Computing, and Physics/Science map to specialized labs; everything else
 * (including missing or unknown metadata) deterministically uses the
 * `general-ink` fallback.
 */
export function mapMarbleSubjectToLab(
  rawSubject: unknown,
  rawDomain?: unknown,
  rawTitle?: unknown,
): LabId {
  const subject = cleanText(rawSubject, 120).toLowerCase();
  const domain = cleanText(rawDomain, 200).toLowerCase();
  const title = cleanText(rawTitle, 200).toLowerCase();

  if (!subject) return "general-ink";

  if (/^(mathematics|math|maths)\b/.test(subject)) return "visual-math";
  if (/^(computing|computer science|computer|programming|coding|informatics|cs)\b/.test(subject)) {
    return "python-trace";
  }
  if (/^(physics|physical science)\b/.test(subject)) return "physics-motion";
  if (/^science\b/.test(subject) || /^general science\b/.test(subject)) {
    const haystack = `${domain} ${title}`;
    if (
      /(physics|force|motion|energy|wave|sound|light|electric|magnet|gravity|speed|velocity|friction|pendulum|circuit|projectile|collision)/.test(
        haystack,
      )
    ) {
      return "physics-motion";
    }
    return "general-ink";
  }
  return "general-ink";
}

/** Maps a raw Marble subject onto InkLab's TopicSchema subject enum. */
export function mapMarbleSubject(rawSubject: unknown): Topic["subject"] {
  const subject = cleanText(rawSubject, 120).toLowerCase();
  if (!subject) return "general";
  if (/^(mathematics|math|maths)\b/.test(subject)) return "math";
  if (/^(computing|computer science|computer|programming|coding|informatics|cs)\b/.test(subject)) {
    return "cs";
  }
  if (/^(physics|physical science|science|general science|biology|chemistry|earth science)\b/.test(subject)) {
    return "science";
  }
  if (/^(python|programming in python)\b/.test(subject)) return "python";
  if (/^(math|mathematics)\b/.test(subject)) return "math";
  return "general";
}

function mapMarbleType(rawType: unknown): Topic["type"] {
  const t = cleanText(rawType, 40).toUpperCase();
  if (t === "PROCEDURAL") return "procedural";
  if (t === "REPRESENTATIONAL") return "representational";
  return "conceptual";
}

/** Default lab config, assessment condition, and quick checks per lab. */
export function getMarbleLabDefaults(labId: LabId): {
  initialLabConfig: Record<string, unknown>;
  assessmentCondition: string;
  quickChecks: QuickCheck[];
} {
  switch (labId) {
    case "visual-math":
      return {
        initialLabConfig: {
          mode: "circle-slice",
          slices: 8,
          radius: 3,
          slope: 1,
          intercept: 0,
          angleDeg: 45,
          curveA: 1,
          pointX: 1,
          rectangles: 8,
        },
        assessmentCondition: "slices_gte:32",
        quickChecks: [
          {
            id: "marble_slices_16",
            prompt: "Increase the circle slices to at least 16 and watch the unrolled wedges straighten.",
            expectedCondition: "slices_gte:16",
            hint: "Drag the slice-count slider toward the right.",
          },
          {
            id: "marble_slices_32",
            prompt: "Raise the circle slice count to 32 so the approximation approaches a rectangle.",
            expectedCondition: "slices_gte:32",
            hint: "Increase the slice count until the rough edges nearly disappear.",
          },
        ],
      };
    case "physics-motion":
      return {
        initialLabConfig: {
          mode: "projectile",
          speed: 25,
          angleDeg: 30,
          gravity: 9.8,
          lengthM: 1.5,
          releaseDeg: 35,
          freq1: 1,
          freq2: 1,
          phaseDeg: 0,
          simTime: 0.5,
        },
        assessmentCondition: "angle_near:45,4&&range_gte:50",
        quickChecks: [
          {
            id: "marble_launch_angle",
            prompt: "Set the launch angle near 45 degrees to maximize projectile range.",
            expectedCondition: "angle_near:45,4",
            hint: "Adjust the launch angle until the arc's landing point is furthest away.",
          },
          {
            id: "marble_range_50",
            prompt: "Tune the projectile so its range reaches at least 50 meters.",
            expectedCondition: "range_gte:50",
            hint: "Balance launch speed and angle.",
          },
        ],
      };
    case "electronics-circuit":
      return {
        initialLabConfig: {
          mode: "dc",
          voltage: 9,
          r1: 10,
          r2: 20,
          r3: 30,
          topology: "series",
          switchClosed: true,
          gate: "AND",
          inputA: true,
          inputB: true,
        },
        assessmentCondition: "mode_is:dc&&current_gte:0.2",
        quickChecks: [
          {
            id: "marble_dc_mode",
            prompt: "Switch the circuit lab to DC series/parallel mode.",
            expectedCondition: "mode_is:dc",
            hint: "Choose the DC circuit mode tab.",
          },
          {
            id: "marble_current_02",
            prompt: "Adjust the voltage or resistances until the current is at least 0.2 A.",
            expectedCondition: "current_gte:0.2",
            hint: "Use Ohm's law: increase voltage or lower resistance.",
          },
        ],
      };
    case "stats-data":
      return {
        initialLabConfig: { mode: "normal", mu: 0, sigma: 1, z: 1 },
        assessmentCondition: "z_gte:1.96&&right_tail_lte:0.05",
        quickChecks: [
          {
            id: "marble_normal_mode",
            prompt: "Open the normal distribution view in the Statistics & Data lab.",
            expectedCondition: "mode_is:normal",
            hint: "Switch to the normal distribution mode.",
          },
          {
            id: "marble_z_196",
            prompt: "Move the z-score to about 1.96 standard deviations.",
            expectedCondition: "z_gte:1.96",
            hint: "Drag the z-score slider right until it reaches the 95% critical value.",
          },
        ],
      };
    case "music-theory":
      return {
        initialLabConfig: { selectedNote: "C4", selectedKey: "C" },
        assessmentCondition: "interval_semitones:7",
        quickChecks: [
          {
            id: "marble_key_c",
            prompt: "Select C major as the active key on the Circle of Fifths.",
            expectedCondition: "key_is:C",
            hint: "Click the C major key on the Circle of Fifths wheel.",
          },
          {
            id: "marble_perfect_fifth",
            prompt: "Play an interval of 7 semitones (a perfect fifth).",
            expectedCondition: "interval_semitones:7",
            hint: "Select a root note and then play the interval seven semitones above it.",
          },
        ],
      };
    case "economics-sim":
      return {
        initialLabConfig: { mode: "supply-demand", demandShift: 0, supplyShift: 0 },
        assessmentCondition: "mode_is:supply-demand&&price_gte:26",
        quickChecks: [
          {
            id: "marble_econ_mode",
            prompt: "Open the supply-and-demand market simulator.",
            expectedCondition: "mode_is:supply-demand",
            hint: "Choose the supply & demand mode.",
          },
          {
            id: "marble_price_26",
            prompt: "Shift demand or supply until the equilibrium price is at least 26.",
            expectedCondition: "price_gte:26",
            hint: "Try shifting demand to the right.",
          },
        ],
      };
    case "general-ink":
      return {
        initialLabConfig: { reflection: "" },
        assessmentCondition: "reflection_written",
        quickChecks: [
          {
            id: "marble_reflection_20",
            prompt: "Write at least 20 characters explaining the idea in your own words.",
            expectedCondition: "reflection_gte:20",
            hint: "Start with a sentence that describes what the idea means.",
          },
          {
            id: "marble_reflection_80",
            prompt: "Expand your reflection to 80+ characters with an example.",
            expectedCondition: "reflection_gte:80",
            hint: "Add a concrete example from everyday life.",
          },
        ],
      };
    case "python-trace":
    default:
      return {
        initialLabConfig: {
          code: "x = 1\nx = x + 1\nprint(x)",
          targetLine: 3,
        },
        assessmentCondition: "var_equals:x=2&&stdout_contains:2",
        quickChecks: [
          {
            id: "marble_python_rebind",
            prompt: "Step through the code until x is rebound to 2.",
            expectedCondition: "var_equals:x=2",
            hint: "Step forward past the line x = x + 1.",
          },
          {
            id: "marble_python_stdout",
            prompt: "Run to the print line and confirm stdout contains 2.",
            expectedCondition: "stdout_contains:2",
            hint: "Step to the final print line.",
          },
        ],
      };
  }
}

function resolveAgeRange(raw: Record<string, unknown>): [number, number] {
  let start = typeof raw.ageRangeStart === "number" ? raw.ageRangeStart : undefined;
  let end = typeof raw.ageRangeEnd === "number" ? raw.ageRangeEnd : undefined;
  if (Array.isArray(raw.ageRange) && raw.ageRange.length >= 2) {
    if (start === undefined && typeof raw.ageRange[0] === "number") start = raw.ageRange[0];
    if (end === undefined && typeof raw.ageRange[1] === "number") end = raw.ageRange[1];
  }
  const clampAge = (n: number, fallback: number) =>
    Number.isFinite(n) ? Math.max(3, Math.min(99, Math.round(n))) : fallback;
  let lo = clampAge(start ?? DEFAULT_AGE_RANGE[0], DEFAULT_AGE_RANGE[0]);
  let hi = clampAge(end ?? DEFAULT_AGE_RANGE[1], DEFAULT_AGE_RANGE[1]);
  if (hi < lo) [lo, hi] = [hi, lo];
  return [lo, hi];
}

/**
 * Adapts a single raw Marble topic into an InkLab Topic. Returns null only if
 * the raw entry has no usable string id (all other missing metadata falls back
 * deterministically).
 */
export function adaptMarbleTopic(
  raw: unknown,
  options?: { index?: number; slugRegistry?: Map<string, string> },
): Topic | null {
  const rec = asRecord(raw);
  if (!rec) return null;
  const id = cleanText(rec.id, 128);
  if (!id) return null;

  const title =
    cleanText(rec.name, 200) || cleanText(rec.title, 200) || `Untitled Marble Topic ${id}`;
  const rawSubject = rec.subject;
  const labId = mapMarbleSubjectToLab(rawSubject, rec.domain, title);
  const subject = mapMarbleSubject(rawSubject);
  const type = mapMarbleType(rec.type);

  const description =
    cleanText(rec.description, MAX_TEXT_LEN) ||
    `Explore the core idea of "${title}" through an interactive InkLab activity.`;

  const evidence: string[] = [];
  if (Array.isArray(rec.evidence)) {
    for (const item of rec.evidence) {
      const text = cleanText(item, 400);
      if (text) evidence.push(text);
      if (evidence.length >= MAX_TOPIC_EVIDENCE) break;
    }
  }
  if (evidence.length === 0) {
    evidence.push(`Explain the core idea of "${title}" in your own words.`);
  }

  const misconceptions: string[] = [];
  if (Array.isArray(rec.misconceptions)) {
    for (const item of rec.misconceptions) {
      const text = cleanText(item, 300);
      if (text) misconceptions.push(text);
      if (misconceptions.length >= 5) break;
    }
  }
  if (misconceptions.length === 0) {
    misconceptions.push(
      `Memorizing the steps for "${title}" without checking why the underlying idea works.`,
    );
  }

  const promptFromRaw = cleanText(rec.assessmentPrompt, 500);
  const defaults = getMarbleLabDefaults(labId);
  const assessmentPrompt =
    promptFromRaw ||
    `Complete the interactive check for "${title}" and explain the idea in your own words.`;

  // Keep the generated condition aligned with the target lab's recognized verbs.
  const assessmentCondition = validateConditionForLab(labId, defaults.assessmentCondition).valid
    ? defaults.assessmentCondition
    : labId === "general-ink"
      ? "reflection_written"
      : defaults.assessmentCondition;

  const existingSlug = cleanText(rec.slug, 120);
  const baseSlug = slugify(existingSlug || title || id);
  let slug = baseSlug || `marble-${stableHash(id).toString(36)}`;
  if (options?.slugRegistry) {
    const taken = options.slugRegistry.get(slug);
    if (taken && taken !== id) {
      const suffix = stableHash(id).toString(36).slice(0, 6);
      slug = `${slug.slice(0, 80)}-${suffix}`;
    }
    options.slugRegistry.set(slug, id);
  }

  const quickChecks = defaults.quickChecks
    .filter((check) => validateConditionForLab(labId, check.expectedCondition).valid)
    .map((check) => ({ ...check, id: `${check.id}_${stableHash(id).toString(36).slice(0, 5)}` }));

  const conceptualOption = evidence[0].slice(0, 200);
  const misconceptionOption = `Misconception: ${misconceptions[0]}`.slice(0, 240);
  const distractor = `The idea behind "${title}" never changes when the lab inputs change.`.slice(0, 240);

  return {
    id,
    slug,
    title: title.slice(0, 200),
    subject,
    type,
    ageRange: resolveAgeRange(rec),
    description,
    labId,
    initialLabConfig: defaults.initialLabConfig,
    evidence,
    misconceptions,
    assessmentPrompt,
    assessmentCondition,
    quickChecks: quickChecks.length > 0 ? quickChecks : undefined,
    sampleQuestion: `Why does "${title}" behave the way shown in the lab?`,
    conceptualCheck: {
      type: "multiple-choice",
      question: `Which statement best demonstrates understanding of "${title}"?`,
      options: [conceptualOption, misconceptionOption, distractor],
      correctIndex: 0,
      explanation: "Compare the evidence statements with the misconceptions.",
    },
  };
}

/**
 * Adapts raw `topics.json` + `dependencies.json` payloads (either the full
 * `{ topics: [...] }` / `{ dependencies: [...] }` documents or bare arrays).
 * Never throws on malformed upstream data; returns a structured failure.
 */
export function adaptMarbleTaxonomy(
  rawTopicsJson: unknown,
  rawDependenciesJson: unknown,
): MarbleAdaptationResult {
  const warnings: string[] = [];
  const rawTopics = extractRawList(rawTopicsJson, ["topics", "data", "items"]);
  if (!rawTopics) {
    return {
      ok: false,
      error: "Marble topics.json must be an array or an object with a topics array.",
      warnings,
    };
  }
  const rawDeps = extractRawList(rawDependenciesJson, ["dependencies", "edges", "data", "items"]);
  if (!rawDeps) {
    return {
      ok: false,
      error: "Marble dependencies.json must be an array or an object with a dependencies array.",
      warnings,
    };
  }

  const slugRegistry = new Map<string, string>();
  const topics: Topic[] = [];
  const seenIds = new Set<string>();

  rawTopics.forEach((raw, index) => {
    const topic = adaptMarbleTopic(raw, { index, slugRegistry });
    if (!topic) {
      warnings.push(`Skipped topic at index ${index}: missing stable string id.`);
      return;
    }
    if (seenIds.has(topic.id)) {
      warnings.push(`Skipped duplicate topic id "${topic.id}" at index ${index}.`);
      return;
    }
    seenIds.add(topic.id);
    topics.push(topic);
  });

  if (topics.length === 0) {
    return {
      ok: false,
      error: "No valid Marble topics with stable ids were found.",
      warnings,
    };
  }

  const edgeMap = new Map<string, DependencyEdge>();
  rawDeps.forEach((raw, index) => {
    const rec = asRecord(raw);
    if (!rec) {
      warnings.push(`Skipped dependency at index ${index}: not an object.`);
      return;
    }
    const topicId = cleanText(rec.topicId, 128);
    const prerequisiteId = cleanText(rec.prerequisiteId, 128);
    if (!topicId || !prerequisiteId) {
      warnings.push(`Skipped dependency at index ${index}: missing topicId or prerequisiteId.`);
      return;
    }
    if (topicId === prerequisiteId) {
      warnings.push(`Skipped self-dependency on "${topicId}".`);
      return;
    }
    if (!seenIds.has(topicId) || !seenIds.has(prerequisiteId)) {
      warnings.push(
        `Skipped dependency "${prerequisiteId}" -> "${topicId}": references a topic outside the imported bundle.`,
      );
      return;
    }
    const strength = rec.strength === "soft" ? "soft" : "hard";
    const reason =
      cleanText(rec.reason, 300) || "Prerequisite relationship from the Marble taxonomy.";
    const key = `${prerequisiteId}->${topicId}`;
    edgeMap.set(key, { topicId, prerequisiteId, strength, reason });
  });

  const dependencies = Array.from(edgeMap.values());

  const parsed = CurriculumBundleSchema.safeParse({ topics, dependencies });
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return {
      ok: false,
      error: issue
        ? `Adapted Marble bundle failed schema validation at ${issue.path.join(".")}: ${issue.message}`
        : "Adapted Marble bundle failed schema validation.",
      warnings,
    };
  }

  const dagCheck = validateDagNoCycles(parsed.data.topics, parsed.data.dependencies);
  if (!dagCheck.valid) {
    return {
      ok: false,
      error: dagCheck.error || "Adapted Marble bundle contains a dependency cycle.",
      warnings,
    };
  }

  return { ok: true, bundle: parsed.data, warnings };
}

/**
 * Convenience wrapper for callers that expect a bundle or an exception rather
 * than the structured result.
 */
export function adaptMarbleTaxonomyOrThrow(
  rawTopicsJson: unknown,
  rawDependenciesJson: unknown,
): CurriculumBundle {
  const result = adaptMarbleTaxonomy(rawTopicsJson, rawDependenciesJson);
  if (!result.ok) throw new Error(result.error);
  return result.bundle;
}

/** Runtime guard used by tests/callers to check raw shapes before adapting. */
export const RawMarbleTopicSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().optional(),
    title: z.string().optional(),
    subject: z.string().optional(),
    domain: z.string().optional(),
    description: z.string().optional(),
    type: z.string().optional(),
  })
  .passthrough();
