import { describe, expect, it } from "vitest";
import { LAB_IDS } from "../../src/curriculum/schema.ts";
import {
  GENERATE_TOPIC_SYSTEM_INSTRUCTION,
  GENERATED_TOPIC_JSON_SCHEMA,
} from "../../src/ai/prompts/generate-topic.ts";
import { EXPLAIN_SYSTEM_INSTRUCTION } from "../../src/ai/prompts/explain-beats.ts";
import { validateConditionForLab, LAB_CONDITION_VERBS } from "../../src/labs/condition-catalog.ts";
import { LAB_MANIFESTS, LAB_MANIFEST_BY_ID, getLabManifest } from "../../src/labs/manifests.ts";
import { ALL_LAB_IDS, LAB_METADATA, labShortLabel } from "../../src/labs/registry.ts";

describe("lab manifest single source of truth", () => {
  it("covers every LAB_IDS entry exactly once and exposes complete metadata", () => {
    expect(LAB_MANIFESTS.map((m) => m.id)).toEqual([...LAB_IDS]);
    expect(ALL_LAB_IDS).toEqual([...LAB_IDS]);
    expect(Object.keys(LAB_MANIFEST_BY_ID).sort()).toEqual([...LAB_IDS].sort());
    expect(Object.keys(LAB_METADATA).sort()).toEqual([...LAB_IDS].sort());
    expect(Object.keys(LAB_CONDITION_VERBS).sort()).toEqual([...LAB_IDS].sort());

    for (const manifest of LAB_MANIFESTS) {
      expect(manifest.name.length).toBeGreaterThan(0);
      expect(manifest.shortLabel.length).toBeGreaterThan(0);
      expect(manifest.tagline.length).toBeGreaterThan(0);
      expect(manifest.supportedActions.length).toBeGreaterThan(0);
      expect(manifest.conditionVerbs.length).toBeGreaterThan(0);
      expect(Object.keys(manifest.defaultConfig).length).toBeGreaterThan(0);
      expect(manifest.defaultAssessmentCondition.length).toBeGreaterThan(0);
      expect(manifest.defaultQuickChecks.length).toBeGreaterThan(0);
      expect(labShortLabel(manifest.id)).toBe(manifest.shortLabel);
      expect(LAB_METADATA[manifest.id].name).toBe(manifest.name);
      expect(LAB_METADATA[manifest.id].supportedActions).toEqual([...manifest.supportedActions]);
      expect(LAB_CONDITION_VERBS[manifest.id]).toEqual(manifest.conditionVerbs.map((v) => v.name));
    }
  });

  it("keeps condition verb argument requirements accurate for every manifest", () => {
    for (const manifest of LAB_MANIFESTS) {
      for (const verb of manifest.conditionVerbs) {
        if (verb.requiresArg) {
          expect(validateConditionForLab(manifest.id, `${verb.name}:1`).valid, `${manifest.id}:${verb.name}:1`).toBe(true);
          expect(validateConditionForLab(manifest.id, verb.name).valid, `${manifest.id}:${verb.name} missing arg`).toBe(false);
        } else {
          expect(validateConditionForLab(manifest.id, verb.name).valid, `${manifest.id}:${verb.name}`).toBe(true);
        }
      }
    }
  });

  it("embeds every manifest id and verb in the AI prompts, command guide, and JSON schema enum", () => {
    const topicSchema = GENERATED_TOPIC_JSON_SCHEMA as {
      properties: { topic: { properties: { labId: { enum: string[] } } } };
    };
    expect(topicSchema.properties.topic.properties.labId.enum).toEqual([...LAB_IDS]);

    for (const manifest of LAB_MANIFESTS) {
      expect(GENERATE_TOPIC_SYSTEM_INSTRUCTION).toContain(`labId: "${manifest.id}"`);
      expect(GENERATE_TOPIC_SYSTEM_INSTRUCTION).toContain(manifest.generatePrompt);
      expect(EXPLAIN_SYSTEM_INSTRUCTION).toContain(manifest.commandGuide);
      expect(manifest.commandGuide).toContain(`${manifest.id}:`);
      for (const verb of manifest.conditionVerbs) {
        expect(verb.name).toMatch(/^[a-z0-9_]+$/);
        expect(GENERATE_TOPIC_SYSTEM_INSTRUCTION).toContain(verb.name);
      }
    }
  });

  it("falls back to python-trace for unknown runtime lab keys", () => {
    const fallback = getLabManifest("unknown-lab" as never);
    expect(fallback.id).toBe("python-trace");
  });
});
