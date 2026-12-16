import type { LabId } from "../curriculum/schema.ts";

/**
 * Single source of truth for the condition verbs each deterministic lab can
 * evaluate. Used by AI prompt validation, prompt-eval tests, and the Marble
 * taxonomy adapter so generated assessment conditions are guaranteed to be
 * recognized by the target lab.
 */
export const LAB_CONDITION_VERBS: Record<LabId, readonly string[]> = {
  "python-trace": [
    "var_equals",
    "var_len",
    "aliased_same_heap",
    "distinct_heap",
    "stdout_contains",
    "line_gte",
    "step_gte",
    "var_exists",
    "frame_depth_gte",
  ],
  "visual-math": [
    "mode_is",
    "slices_gte",
    "radius_gte",
    "slope_lte",
    "slope_gte",
    "intercept_gte",
    "intercept_lte",
    "angle_between",
    "point_near",
    "rectangles_gte",
    "rectangles_lte",
    "tangent_slope_gte",
    "tangent_slope_lte",
    "curve_a_gte",
    "curve_a_lte",
    "integral_error_lte",
  ],
  "physics-motion": [
    "mode_is",
    "angle_near",
    "range_gte",
    "gravity_lte",
    "length_gte",
    "period_gte",
    "phase_near",
    "freq_match",
    "time_gt",
    "restitution_near",
    "restitution_gte",
    "restitution_lte",
    "collision_dim_is",
    "kinetic_loss_gte",
    "kinetic_loss_lte",
    "kinetic_energy_conserved",
    "momentum_conserved",
    "mass_total_gte",
    "final_speed1_gte",
    "final_speed2_gte",
    "ke_after_gte",
    "elastic_collision",
    "inelastic_collision",
  ],
  "electronics-circuit": [
    "mode_is",
    "topology_is",
    "switch_closed",
    "led_on",
    "voltage_gte",
    "voltage_lte",
    "resistance_lte",
    "resistance_gte",
    "current_gte",
    "current_lte",
    "current_near",
    "gate_is",
    "input_a_is",
    "input_b_is",
    "output_is",
    "sum_is",
    "carry_is",
    "truth_table_complete",
    "truth_table_rows_gte",
  ],
  "stats-data": [
    "mode_is",
    "mu_near",
    "mu_gte",
    "mu_lte",
    "sigma_gte",
    "sigma_lte",
    "sigma_near",
    "z_gte",
    "z_lte",
    "z_near",
    "left_tail_lte",
    "left_tail_gte",
    "right_tail_lte",
    "right_tail_gte",
    "between_gte",
    "point_count_gte",
    "point_count_lte",
    "r2_gte",
    "r2_lte",
    "slope_gte",
    "slope_lte",
    "intercept_near",
    "correlation_gte",
    "correlation_lte",
    "has_outlier",
  ],
  "music-theory": [
    "note_is",
    "key_is",
    "interval_semitones",
    "interval_near",
    "triad_quality",
    "triad_root_is",
    "progression_length_gte",
    "progression_length_lte",
    "progression_contains_degree",
    "progression_key_is",
    "has_notes",
    "note_octave_gte",
    "note_octave_lte",
  ],
  "economics-sim": [
    "mode_is",
    "demand_shift_gte",
    "demand_shift_lte",
    "supply_shift_gte",
    "supply_shift_lte",
    "price_gte",
    "price_lte",
    "quantity_gte",
    "quantity_lte",
    "consumer_surplus_gte",
    "producer_surplus_gte",
    "total_surplus_gte",
    "nash_count_gte",
    "nash_count_is",
    "nash_cell_is",
    "row_best_response_is",
    "col_best_response_is",
    "row_defect_strictly_dominant",
    "col_defect_strictly_dominant",
  ],
  "general-ink": ["reflection_written", "reflection_gte", "annotations_gte"],
};

export const ALL_CONDITION_VERBS: readonly string[] = Array.from(
  new Set(Object.values(LAB_CONDITION_VERBS).flat()),
);

/** Splits a compound condition into its leaf atoms, stripping grouping parens. */
export function splitConditionAtoms(condition: string): string[] {
  const atoms: string[] = [];
  let current = "";
  for (let i = 0; i < condition.length; i += 1) {
    const ch = condition[i];
    if (ch === "&" && condition[i + 1] === "&") {
      if (current.trim()) atoms.push(current.trim());
      current = "";
      i += 1;
    } else if (ch === "|" && condition[i + 1] === "|") {
      if (current.trim()) atoms.push(current.trim());
      current = "";
      i += 1;
    } else if (ch === "(" || ch === ")") {
      if (current.trim()) atoms.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  if (current.trim()) atoms.push(current.trim());
  return atoms.map((atom) => atom.trim()).filter(Boolean);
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
 * Validates that a condition expression is syntactically balanced and that
 * every atom's verb is supported by the target lab. This is a static
 * satisfiability gate: every accepted verb has at least one reachable state in
 * its lab (verified by tests/labs and the prompt eval suite).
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

  // Balanced grouping and no dangling operators.
  let depth = 0;
  for (let i = 0; i < trimmed.length; i += 1) {
    if (trimmed[i] === "(") depth += 1;
    if (trimmed[i] === ")") depth -= 1;
    if (depth < 0) malformedAtoms.push("unbalanced parentheses");
  }
  if (depth !== 0) malformedAtoms.push("unbalanced parentheses");
  if (/(&&|\|\|)\s*(&&|\|\||\)|$)/.test(trimmed) || /(^|\(|&&|\|\|)\s*(&&|\|\|)/.test(trimmed)) {
    malformedAtoms.push("dangling boolean operator");
  }

  const known = new Set(LAB_CONDITION_VERBS[labId] ?? []);
  const atoms = splitConditionAtoms(trimmed);
  if (atoms.length === 0) malformedAtoms.push("no condition atoms");
  for (const atom of atoms) {
    const verb = getConditionVerb(atom);
    if (!known.has(verb)) unknownVerbs.push(verb || atom);
    const arg = atom.includes(":") ? atom.slice(atom.indexOf(":") + 1).trim() : "";
    const verbsRequiringArg = new Set([
      "var_equals",
      "var_len",
      "aliased_same_heap",
      "distinct_heap",
      "stdout_contains",
      "line_gte",
      "step_gte",
      "var_exists",
      "frame_depth_gte",
      "mode_is",
      "slices_gte",
      "radius_gte",
      "slope_lte",
      "slope_gte",
      "intercept_gte",
      "intercept_lte",
      "angle_between",
      "point_near",
      "rectangles_gte",
      "rectangles_lte",
      "tangent_slope_gte",
      "tangent_slope_lte",
      "curve_a_gte",
      "curve_a_lte",
      "integral_error_lte",
      "angle_near",
      "range_gte",
      "gravity_lte",
      "length_gte",
      "period_gte",
      "phase_near",
      "time_gt",
      "restitution_near",
      "restitution_gte",
      "restitution_lte",
      "collision_dim_is",
      "kinetic_loss_gte",
      "kinetic_loss_lte",
      "mass_total_gte",
      "final_speed1_gte",
      "final_speed2_gte",
      "ke_after_gte",
      "topology_is",
      "voltage_gte",
      "voltage_lte",
      "resistance_lte",
      "resistance_gte",
      "current_gte",
      "current_lte",
      "current_near",
      "gate_is",
      "input_a_is",
      "input_b_is",
      "output_is",
      "sum_is",
      "carry_is",
      "truth_table_rows_gte",
      "mu_near",
      "mu_gte",
      "mu_lte",
      "sigma_gte",
      "sigma_lte",
      "sigma_near",
      "z_gte",
      "z_lte",
      "z_near",
      "left_tail_lte",
      "left_tail_gte",
      "right_tail_lte",
      "right_tail_gte",
      "between_gte",
      "point_count_gte",
      "point_count_lte",
      "r2_gte",
      "r2_lte",
      "slope_gte",
      "slope_lte",
      "intercept_near",
      "correlation_gte",
      "correlation_lte",
      "note_is",
      "key_is",
      "interval_semitones",
      "interval_near",
      "triad_quality",
      "triad_root_is",
      "progression_length_gte",
      "progression_length_lte",
      "progression_contains_degree",
      "progression_key_is",
      "note_octave_gte",
      "note_octave_lte",
      "demand_shift_gte",
      "demand_shift_lte",
      "supply_shift_gte",
      "supply_shift_lte",
      "price_gte",
      "price_lte",
      "quantity_gte",
      "quantity_lte",
      "consumer_surplus_gte",
      "producer_surplus_gte",
      "total_surplus_gte",
      "nash_count_gte",
      "nash_count_is",
      "nash_cell_is",
      "row_best_response_is",
      "col_best_response_is",
      "reflection_gte",
      "annotations_gte",
    ]);
    if (verbsRequiringArg.has(verb) && !arg) {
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
