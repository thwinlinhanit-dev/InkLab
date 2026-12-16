import type { LabId } from "../curriculum/schema.ts";
import { parseConditionExpression } from "./condition-expression.ts";
import { LAB_MANIFEST_BY_ID, LAB_MANIFESTS } from "./manifests.ts";

/**
 * Single source of truth for the condition verbs each deterministic lab can
 * evaluate, derived from the lab manifests. Used by AI prompt validation,
 * prompt-eval tests, and the Marble taxonomy adapter so generated assessment
 * conditions are guaranteed to be recognized by the target lab.
 */
export const LAB_CONDITION_VERBS: Record<LabId, readonly string[]> = Object.fromEntries(
  LAB_MANIFESTS.map((manifest) => [manifest.id, manifest.conditionVerbs.map((v) => v.name)]),
) as unknown as Record<LabId, readonly string[]>;

export const ALL_CONDITION_VERBS: readonly string[] = Array.from(
  new Set(Object.values(LAB_CONDITION_VERBS).flat()),
);

/** Splits a compound condition into its leaf atoms. */
export function splitConditionAtoms(condition: string): string[] {
  const parsed = parseConditionExpression(condition);
  return parsed.atoms;
}

export function getConditionVerb(atom: string): string {
  const idx = atom.indexOf(":");
  return (idx === -1 ? atom : atom.slice(0, idx)).trim();
}

export interface ConditionValidationResult {
  valid: boolean;
  unknownVerbs: string[];
  malformedAtoms: string[];
}

/**
 * Validates that a condition expression parses under the shared boolean grammar
 * (&& binds tighter than ||, parentheses allowed) and that every atom's verb is
 * supported by the target lab with any required argument present.
 */
export function validateConditionForLab(
  labId: LabId,
  condition: string,
): ConditionValidationResult {
  const trimmed = (condition ?? "").trim();
  const unknownVerbs: string[] = [];
  const malformedAtoms: string[] = [];
  if (!trimmed) {
    return { valid: false, unknownVerbs, malformedAtoms: ["empty condition"] };
  }

  const parsed = parseConditionExpression(trimmed);
  for (const error of parsed.errors) malformedAtoms.push(error);
  if (parsed.atoms.length === 0 && parsed.errors.length === 0) {
    malformedAtoms.push("no condition atoms");
  }

  const manifest = LAB_MANIFEST_BY_ID[labId];
  const known = new Map(
    (manifest?.conditionVerbs ?? []).map((v) => [v.name, v.requiresArg] as const),
  );
  for (const atom of parsed.atoms) {
    const verb = getConditionVerb(atom);
    if (!known.has(verb)) unknownVerbs.push(verb || atom);
    const arg = atom.includes(":") ? atom.slice(atom.indexOf(":") + 1).trim() : "";
    if (known.get(verb) === true && !arg) {
      malformedAtoms.push(`${atom} (missing argument)`);
    }
  }

  return {
    valid: unknownVerbs.length === 0 && malformedAtoms.length === 0,
    unknownVerbs,
    malformedAtoms,
  };
}

export function isConditionKnownForLab(labId: LabId, condition: string): boolean {
  return validateConditionForLab(labId, condition).valid;
}
