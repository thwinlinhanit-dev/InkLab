import type { LabId, QuickCheck, Topic } from "../curriculum/schema.ts";

export interface LabConditionVerb {
  name: string;
  requiresArg: boolean;
}

export interface LabManifest {
  id: LabId;
  name: string;
  /** Compact label used on Knowledge Tree cards and filters. */
  shortLabel: string;
  tagline: string;
  primarySubject: Topic["subject"];
  modes: readonly string[];
  supportedActions: readonly string[];
  conditionVerbs: readonly LabConditionVerb[];
  defaultConfig: Record<string, unknown>;
  defaultAssessmentCondition: string;
  defaultQuickChecks: readonly QuickCheck[];
  /** Per-lab block embedded in the generate-topic system instruction. */
  generatePrompt: string;
  /** Per-lab command line embedded in the explain-beats system instruction. */
  commandGuide: string;
}

function verb(name: string, requiresArg: boolean): LabConditionVerb {
  return { name, requiresArg };
}
function withArg(...names: string[]): LabConditionVerb[] {
  return names.map((name) => verb(name, true));
}
function noArg(...names: string[]): LabConditionVerb[] {
  return names.map((name) => verb(name, false));
}

const PYTHON_GENERATE_PROMPT = `(subject: "python" or "cs"):
   - initialLabConfig: { "code": "<4-8 line valid Python using assignment, lists, slicing, range(), for loops, if/else, append, print, functions>", "targetLine": number? }
   - Condition verbs: "var_equals:name=val", "var_len:name=3", "aliased_same_heap:a,b", "distinct_heap:a,b", "stdout_contains:text", "line_gte:2", "step_gte:2", "var_exists:name", "frame_depth_gte:2".`;

const MATH_GENERATE_PROMPT = `(subject: "math"):
   - initialLabConfig: { "mode": "circle-slice"|"linear-slope"|"unit-circle"|"calculus", slices?, radius?, slope?, intercept?, angleDeg?, curveA?, pointX?, rectangles? }
   - Condition verbs: "mode_is:calculus", "slices_gte:24", "radius_gte:3", "slope_lte:-1", "slope_gte:2", "intercept_gte:2", "intercept_lte:4", "angle_between:120,165", "point_near:1.5,0.3", "rectangles_gte:24", "rectangles_lte:100", "tangent_slope_gte:2", "tangent_slope_lte:6", "curve_a_gte:1", "curve_a_lte:3", "integral_error_lte:0.5".`;

const PHYSICS_GENERATE_PROMPT = `(subject: "science"):
   - initialLabConfig: { "mode": "projectile"|"pendulum"|"waves"|"collisions", speed?, angleDeg?, gravity?, lengthM?, releaseDeg?, freq1?, freq2?, phaseDeg?, restitution?, m1?, m2? }
   - Condition verbs: "mode_is:collisions", "angle_near:45,5", "range_gte:70", "gravity_lte:3", "length_gte:2.5", "period_gte:3.1", "phase_near:180,15", "freq_match", "time_gt:0.5", "restitution_near:0.5,0.05", "restitution_gte:0.9", "restitution_lte:0.5", "collision_dim_is:2d", "kinetic_loss_gte:5", "kinetic_loss_lte:1", "kinetic_energy_conserved", "momentum_conserved", "mass_total_gte:6", "final_speed1_gte:1", "final_speed2_gte:1", "ke_after_gte:5", "elastic_collision", "inelastic_collision".`;

const ELECTRONICS_GENERATE_PROMPT = `(subject: "science" or "cs"):
   - initialLabConfig: { "mode": "dc"|"logic", voltage?, r1?, r2?, r3?, topology?: "series"|"parallel"|"mixed", switchClosed?, gate?: "AND"|"OR"|"XOR"|"NAND"|"HALF_ADDER", inputA?, inputB? }
   - Condition verbs: "mode_is:logic", "topology_is:parallel", "switch_closed", "led_on", "voltage_gte:9", "voltage_lte:12", "resistance_lte:15", "resistance_gte:10", "current_gte:0.3", "current_lte:2", "current_near:0.5,0.05", "gate_is:XOR", "input_a_is:1", "input_b_is:0", "output_is:1", "sum_is:1", "carry_is:1", "truth_table_complete", "truth_table_rows_gte:4".`;

const STATS_GENERATE_PROMPT = `(subject: "math"):
   - initialLabConfig: { "mode": "normal"|"regression", mu?, sigma?, z?, points?: [{x,y}] }
   - Condition verbs: "mode_is:regression", "mu_near:0,0.2", "mu_gte:2", "mu_lte:-1", "sigma_gte:2", "sigma_lte:0.8", "sigma_near:1,0.1", "z_gte:1", "z_lte:-1", "z_near:1.96,0.1", "left_tail_lte:0.1", "left_tail_gte:0.5", "right_tail_lte:0.1", "right_tail_gte:0.5", "between_gte:0.68", "point_count_gte:6", "point_count_lte:5", "r2_gte:0.9", "r2_lte:0.5", "slope_gte:1", "slope_lte:0", "intercept_near:1,0.5", "correlation_gte:0.8", "correlation_lte:0", "has_outlier".`;

const MUSIC_GENERATE_PROMPT = `(subject: "general" or "math" or "cs"):
   - initialLabConfig: { "selectedNote": "C4", "selectedKey": "C" }
   - Note: to make conditions like "interval_semitones:7" or "triad_quality:major" satisfiable, state the target in the assessment prompt so the learner plays that interval/triad (e.g., play a perfect fifth from C4). Good mastery conditions: "note_is:D4", "key_is:G", "note_octave_gte:5", "note_octave_lte:4", "triad_quality:major|minor", "triad_root_is:C", "interval_semitones:7", "interval_near:7,1", "progression_length_gte:4", "progression_length_lte:3", "progression_contains_degree:5", "progression_key_is:C", "has_notes".`;

const ECONOMICS_GENERATE_PROMPT = `(subject: "general" or "cs" or "math"):
   - initialLabConfig: { "mode": "supply-demand"|"game-theory", demandShift?, supplyShift?, rowConfessColConfess? ... colSilentColSilent? }
   - Condition verbs: "mode_is:game-theory", "demand_shift_gte:2", "demand_shift_lte:-1", "supply_shift_gte:2", "supply_shift_lte:-1", "price_gte:25", "price_lte:15", "quantity_gte:60", "quantity_lte:40", "consumer_surplus_gte:50", "producer_surplus_gte:50", "total_surplus_gte:100", "nash_count_gte:1", "nash_count_is:2", "nash_cell_is:1,1", "row_best_response_is:0,1", "col_best_response_is:0,1", "row_defect_strictly_dominant", "col_defect_strictly_dominant".`;

const GENERAL_GENERATE_PROMPT = `(any open-ended reading, history, biology, or conceptual subject):
   - initialLabConfig: { "reflection": "" }
   - Condition verbs: "reflection_written", "reflection_gte:40", "annotations_gte:1".`;

const CHEMISTRY_GENERATE_PROMPT = `(subject: "science"):
   - initialLabConfig: { "mode": "dilution"|"ph"|"titration", stockMolarity?, stockVolumeMl?, finalVolumeMl?, solutionKind?: "strong-acid"|"strong-base", phMolarity?, analyteMolarity?, analyteVolumeMl?, titrantMolarity?, titrantVolumeMl? }
   - Model scope: ideal aqueous strong monoprotic acid/base at 25 C, complete dissociation, no weak-acid equilibrium or buffers. Always state the ideal assumptions when relevant.
   - Condition verbs: "mode_is:dilution", "solution_kind_is:strong-acid", "molarity_near:0.1,0.003", "molarity_gte:0.1", "molarity_lte:0.2", "dilution_factor_gte:20", "ph_near:2.0,0.05", "ph_gte:2", "ph_lte:12", "titrant_volume_near:25,0.1", "equivalence_reached".`;

const OPTICS_GENERATE_PROMPT = `(subject: "science"):
   - initialLabConfig: { "lensType": "convex"|"concave", focalLengthCm?, objectDistanceCm?, objectHeightCm?, screenDistanceCm?, raysVisible? }
   - Model scope: paraxial thin lens only. focalLengthCm is signed (positive converging/convex, negative diverging/concave); positive imageDistanceCm is real on the opposite side, negative is virtual on the same side.
   - Note: state the target lens type and distances in the assessment prompt so the learner moves the object/screen to satisfy the condition.
   - Condition verbs: "lens_type_is:convex", "focal_length_near:10,0.5", "object_distance_near:20,0.5", "image_distance_near:20,1", "magnification_near:-1,0.1", "image_real_is:true", "image_inverted_is:true", "image_magnified_is:true", "screen_focused", "rays_visible_is:true".`;

const PROBABILITY_GENERATE_PROMPT = `(subject: "math"):
   - initialLabConfig: { "mode": "bayes"|"simulation", prior?, sensitivity?, falsePositive?, samples?, seed? }
   - Probabilities are in [0,1]; samples is an integer in [0,10000]; simulation is deterministic for a fixed seed and sample count.
   - Condition verbs: "mode_is:bayes", "prior_near:0.01,0.005", "sensitivity_near:0.99,0.01", "false_positive_near:0.05,0.01", "posterior_near:0.167,0.01", "posterior_gte:0.5", "posterior_lte:0.2", "positive_rate_near:0.0594,0.005", "samples_gte:500", "samples_lte:1000", "observed_positive_rate_near:0.059,0.015", "observed_posterior_near:0.167,0.05".`;

const LINEAR_ALGEBRA_GENERATE_PROMPT = `(subject: "math"):
   - initialLabConfig: { "mode": "transform"|"compose", m00?, m01?, m10?, m11?, n00?, n01?, n10?, n11?, order?: "MN"|"NM" }
   - Matrix M = [[m00,m01],[m10,m11]] acts on the plane; column 1 is the image of (1,0) and column 2 is the image of (0,1). Entries are clamped to [-4,4].
   - Model scope: 2x2 real matrices on R^2. det, trace, unit-square area, basis independence, and eigenvalue reality refer to M. Eigenvalues are real iff trace^2 - 4*det >= 0. Composition order MN means M*N (apply N first, then M); NM means N*M (apply M first, then N).
   - Note: state the target matrix entries or properties in the assessment prompt so the learner edits M or the composition order.
   - Condition verbs: "mode_is:transform", "m00_near:1,0.05", "m01_near:1,0.05", "m10_near:0,0.05", "m11_near:1,0.05", "determinant_near:1,0.05", "trace_near:2,0.05", "unit_square_area_near:1,0.05", "basis_independent", "eigenvalue_real", "composition_order_is:MN".`;

const GENETICS_GENERATE_PROMPT = `(subject: "science"):
   - initialLabConfig: { "mode": "punnett"|"pedigree", "parent1": "AA"|"Aa"|"aa", "parent2": "AA"|"Aa"|"aa", "inheritanceMode": "autosomal_recessive"|"autosomal_dominant", offspringCount?, seed? }
   - Model scope: single-gene autosomal Mendelian traits with complete dominance only (autosomal recessive and autosomal dominant). Genotypes are AA, Aa, aa; offspring are four equally likely Punnett outcomes. Simulated offspring use a seeded deterministic PRNG (count 0-1000, seed 0-2147483647).
   - Note: carrier_probability is the probability an unaffected sibling is a carrier (Aa) under autosomal recessive inheritance (for Aa x Aa it is 2/3 = 0.667). Pedigree mode asks the learner to select an inheritance hypothesis consistent with the family tree (two unaffected parents with an affected child fits autosomal recessive).
   - Condition verbs: "mode_is:punnett", "parent1_is:Aa", "parent2_is:Aa", "punnett_complete", "phenotype_ratio_near:3,0.1", "carrier_probability_near:0.667,0.01", "inheritance_mode_is:autosomal_recessive", "affected_count_gte:1".`;

export const LAB_MANIFESTS: readonly LabManifest[] = [
  {
    id: "python-trace",
    name: "Python Memory & Trace Lab",
    shortLabel: "Memory Lab",
    tagline: "Deterministic line-by-line execution with call-stack frames and heap reference pointers.",
    primarySubject: "python",
    modes: [],
    supportedActions: ["load_code", "run_trace", "step_to_line", "step_forward", "step_back", "restore_snapshot"],
    conditionVerbs: withArg(
      "var_equals",
      "var_len",
      "aliased_same_heap",
      "distinct_heap",
      "stdout_contains",
      "line_gte",
      "step_gte",
      "var_exists",
      "frame_depth_gte",
    ),
    defaultConfig: { code: "x = 1\nx = x + 1\nprint(x)", targetLine: 3 },
    defaultAssessmentCondition: "var_equals:x=2&&stdout_contains:2",
    defaultQuickChecks: [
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
    generatePrompt: PYTHON_GENERATE_PROMPT,
    commandGuide: `python-trace: "step_to_line" {line}, "run_trace" {}, "restore_snapshot" {snapshot}.`,
  },
  {
    id: "visual-math",
    name: "Visual Math Canvas",
    shortLabel: "Math Canvas",
    tagline: "Geometric slicing, slope-intercept explorer, unit circle projection, and calculus explorer.",
    primarySubject: "math",
    modes: ["circle-slice", "linear-slope", "unit-circle", "calculus"],
    supportedActions: [
      "set_mode",
      "set_slices",
      "set_radius",
      "set_slope",
      "set_intercept",
      "set_angle",
      "set_function",
      "set_point",
      "set_rectangles",
      "restore_snapshot",
    ],
    conditionVerbs: withArg(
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
    ),
    defaultConfig: {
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
    defaultAssessmentCondition: "slices_gte:32",
    defaultQuickChecks: [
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
    generatePrompt: MATH_GENERATE_PROMPT,
    commandGuide: `visual-math: "set_slices" {slices}, "set_slope" {slope}, "set_intercept" {intercept}, "set_angle" {angleDeg}, "set_function" {curveA?}, "set_point" {pointX}, "set_rectangles" {rectangles}, "set_mode" {mode}.`,
  },
  {
    id: "physics-motion",
    name: "Physics & Wave Simulator",
    shortLabel: "Physics Sim",
    tagline: "Kinematics, pendulum energy, wave superposition, and elastic/inelastic collisions.",
    primarySubject: "science",
    modes: ["projectile", "pendulum", "waves", "collisions"],
    supportedActions: [
      "set_mode",
      "set_speed",
      "set_angle",
      "set_gravity",
      "set_length",
      "set_phase",
      "set_time",
      "set_masses",
      "set_restitution",
      "set_velocities",
      "restore_snapshot",
    ],
    conditionVerbs: [
      ...withArg(
        "mode_is",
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
      ),
      ...noArg("freq_match", "kinetic_energy_conserved", "momentum_conserved", "elastic_collision", "inelastic_collision"),
    ],
    defaultConfig: {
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
    defaultAssessmentCondition: "angle_near:45,4&&range_gte:50",
    defaultQuickChecks: [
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
    generatePrompt: PHYSICS_GENERATE_PROMPT,
    commandGuide: `physics-motion: "set_angle" {angleDeg}, "set_speed" {speed}, "set_gravity" {gravity}, "set_length" {lengthM}, "set_phase" {phaseDeg}, "set_masses" {m1, m2} or "set_restitution" {restitution}, "set_mode" {mode}.`,
  },
  {
    id: "electronics-circuit",
    name: "Electronics & Digital Logic Lab",
    shortLabel: "Circuit Lab",
    tagline: "DC series/parallel circuit sandbox plus logic-gate and truth-table builder.",
    primarySubject: "science",
    modes: ["dc", "logic"],
    supportedActions: [
      "set_mode",
      "set_voltage",
      "set_r1",
      "set_r2",
      "set_r3",
      "set_topology",
      "toggle_switch",
      "set_gate",
      "set_input_a",
      "set_input_b",
      "restore_snapshot",
    ],
    conditionVerbs: [
      ...withArg(
        "mode_is",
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
      ),
      ...noArg("switch_closed", "led_on", "truth_table_complete"),
    ],
    defaultConfig: {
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
    defaultAssessmentCondition: "mode_is:dc&&current_gte:0.2",
    defaultQuickChecks: [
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
    generatePrompt: ELECTRONICS_GENERATE_PROMPT,
    commandGuide: `electronics-circuit: "set_mode" {mode}, "set_voltage" {voltage}, "set_r1"|"set_r2"|"set_r3" {ohms}, "set_topology" {topology}, "toggle_switch" {}, "set_gate" {gate}, "set_input_a"|"set_input_b" {value}.`,
  },
  {
    id: "stats-data",
    name: "Statistics & Data Lab",
    shortLabel: "Stats Lab",
    tagline: "Normal distribution z-score tails and live least-squares regression with outliers.",
    primarySubject: "math",
    modes: ["normal", "regression"],
    supportedActions: [
      "set_mode",
      "set_mu",
      "set_sigma",
      "set_z",
      "add_point",
      "add_outlier",
      "reset_points",
      "restore_snapshot",
    ],
    conditionVerbs: [
      ...withArg(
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
      ),
      ...noArg("has_outlier"),
    ],
    defaultConfig: { mode: "normal", mu: 0, sigma: 1, z: 1 },
    defaultAssessmentCondition: "z_gte:1.96&&right_tail_lte:0.05",
    defaultQuickChecks: [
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
    generatePrompt: STATS_GENERATE_PROMPT,
    commandGuide: `stats-data: "set_mode" {mode}, "set_mu" {mu}, "set_sigma" {sigma}, "set_z" {z}, "add_outlier" {}, "reset_points" {}.`,
  },
  {
    id: "music-theory",
    name: "Music Theory & Ear Training Lab",
    shortLabel: "Music Lab",
    tagline: "Web Audio piano, Circle of Fifths, intervals, triads, and chord progressions.",
    primarySubject: "general",
    modes: [],
    supportedActions: [
      "select_note",
      "select_key",
      "play_interval",
      "play_triad",
      "play_progression",
      "stop_audio",
      "restore_snapshot",
    ],
    conditionVerbs: [
      ...withArg(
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
      ),
      ...noArg("has_notes"),
    ],
    defaultConfig: { selectedNote: "C4", selectedKey: "C" },
    defaultAssessmentCondition: "interval_semitones:7",
    defaultQuickChecks: [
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
    generatePrompt: MUSIC_GENERATE_PROMPT,
    commandGuide: `music-theory: "select_note" {note}, "select_key" {key}, "play_interval" {root?, semitones?}, "play_triad" {root?, quality?}, "play_progression" {key?, degrees}.`,
  },
  {
    id: "economics-sim",
    name: "Economics & Game Theory Lab",
    shortLabel: "Economics Lab",
    tagline: "Supply & demand equilibrium with surplus shading plus 2×2 Nash equilibrium solver.",
    primarySubject: "general",
    modes: ["supply-demand", "game-theory"],
    supportedActions: [
      "set_mode",
      "set_demand_shift",
      "set_supply_shift",
      "set_payoffs",
      "restore_snapshot",
    ],
    conditionVerbs: [
      ...withArg(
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
      ),
      ...noArg("row_defect_strictly_dominant", "col_defect_strictly_dominant"),
    ],
    defaultConfig: { mode: "supply-demand", demandShift: 0, supplyShift: 0 },
    defaultAssessmentCondition: "mode_is:supply-demand&&price_gte:26",
    defaultQuickChecks: [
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
    generatePrompt: ECONOMICS_GENERATE_PROMPT,
    commandGuide: `economics-sim: "set_mode" {mode}, "set_demand_shift" {shift}, "set_supply_shift" {shift}.`,
  },
  {
    id: "general-ink",
    name: "General Ink & Image Annotation Studio",
    shortLabel: "General Ink",
    tagline: "Open-ended reflection whiteboard and learner-owned image annotation fallback.",
    primarySubject: "general",
    modes: ["reflection"],
    supportedActions: ["set_reflection", "restore_snapshot"],
    conditionVerbs: [...noArg("reflection_written"), ...withArg("reflection_gte", "annotations_gte")],
    defaultConfig: { reflection: "" },
    defaultAssessmentCondition: "reflection_written",
    defaultQuickChecks: [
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
    generatePrompt: GENERAL_GENERATE_PROMPT,
    commandGuide: `general-ink: "set_reflection" {reflection}.`,
  },
  {
    id: "chemistry-bench",
    name: "Chemistry Bench",
    shortLabel: "Chemistry Bench",
    tagline: "Ideal strong acid/base dilution, pH, and titration bench with live particle and pH views.",
    primarySubject: "science",
    modes: ["dilution", "ph", "titration"],
    supportedActions: [
      "set_mode",
      "set_stock_molarity",
      "set_stock_volume",
      "set_final_volume",
      "set_solution_kind",
      "set_ph_molarity",
      "set_analyte_molarity",
      "set_analyte_volume",
      "set_titrant_molarity",
      "set_titrant_volume",
      "restore_snapshot",
    ],
    conditionVerbs: [
      ...withArg(
        "mode_is",
        "solution_kind_is",
        "molarity_near",
        "molarity_gte",
        "molarity_lte",
        "dilution_factor_gte",
        "ph_near",
        "ph_gte",
        "ph_lte",
        "titrant_volume_near",
      ),
      ...noArg("equivalence_reached"),
    ],
    defaultConfig: {
      mode: "dilution",
      stockMolarity: 2,
      stockVolumeMl: 25,
      finalVolumeMl: 100,
      solutionKind: "strong-acid",
      phMolarity: 0.01,
      analyteMolarity: 0.1,
      analyteVolumeMl: 25,
      titrantMolarity: 0.1,
      titrantVolumeMl: 0,
    },
    defaultAssessmentCondition: "mode_is:dilution&&molarity_near:0.5,0.01",
    defaultQuickChecks: [
      {
        id: "marble_chem_dilution",
        prompt: "Dilute 25.0 mL of 2.00 M stock to 100.0 mL and check the new concentration.",
        expectedCondition: "mode_is:dilution&&molarity_near:0.5,0.01",
        hint: "Use C1V1 = C2V2: the moles of solute stay constant as volume increases.",
      },
      {
        id: "marble_chem_ph",
        prompt: "Switch to pH mode and make a 0.010 M strong acid solution.",
        expectedCondition: "mode_is:ph&&solution_kind_is:strong-acid&&ph_near:2.0,0.05",
        hint: "For a strong monoprotic acid, pH = -log10([H+]).",
      },
    ],
    generatePrompt: CHEMISTRY_GENERATE_PROMPT,
    commandGuide: `chemistry-bench: "set_mode" {mode}, "set_stock_molarity" {molarity}, "set_stock_volume" {volumeMl}, "set_final_volume" {volumeMl}, "set_solution_kind" {kind}, "set_ph_molarity" {molarity}, "set_analyte_molarity" {molarity}, "set_analyte_volume" {volumeMl}, "set_titrant_molarity" {molarity}, "set_titrant_volume" {volumeMl}.`,
  },
  {
    id: "ray-optics",
    name: "Ray Optics Bench",
    shortLabel: "Ray Optics",
    tagline: "Thin-lens ray diagrams with real/virtual images, magnification, and screen focusing.",
    primarySubject: "science",
    modes: ["lens"],
    supportedActions: [
      "set_lens_type",
      "set_focal_length",
      "set_object_distance",
      "set_object_height",
      "set_screen_distance",
      "set_rays_visible",
      "restore_snapshot",
    ],
    conditionVerbs: [
      ...withArg(
        "lens_type_is",
        "focal_length_near",
        "object_distance_near",
        "image_distance_near",
        "magnification_near",
        "image_real_is",
        "image_inverted_is",
        "image_magnified_is",
        "rays_visible_is",
      ),
      ...noArg("screen_focused"),
    ],
    defaultConfig: {
      lensType: "convex",
      focalLengthCm: 10,
      objectDistanceCm: 30,
      objectHeightCm: 4,
      screenDistanceCm: 15,
      raysVisible: true,
    },
    defaultAssessmentCondition: "lens_type_is:convex&&image_distance_near:20,1&&image_real_is:true",
    defaultQuickChecks: [
      {
        id: "marble_optics_image",
        prompt: "Move the object to 20 cm from a 10 cm convex lens and find the real image distance.",
        expectedCondition: "lens_type_is:convex&&image_distance_near:20,1",
        hint: "Use 1/f = 1/do + 1/di.",
      },
      {
        id: "marble_optics_screen",
        prompt: "Place the screen where the projected image is sharp.",
        expectedCondition: "screen_focused",
        hint: "A real image is in focus when the screen sits at di.",
      },
    ],
    generatePrompt: OPTICS_GENERATE_PROMPT,
    commandGuide: `ray-optics: "set_lens_type" {lensType}, "set_focal_length" {focalLengthCm}, "set_object_distance" {objectDistanceCm}, "set_object_height" {objectHeightCm}, "set_screen_distance" {screenDistanceCm}, "set_rays_visible" {visible}.`,
  },
  {
    id: "probability-bayes",
    name: "Probability & Bayes Studio",
    shortLabel: "Bayes Studio",
    tagline: "Bayes tree and natural frequencies beside a deterministic seeded simulation.",
    primarySubject: "math",
    modes: ["bayes", "simulation"],
    supportedActions: [
      "set_mode",
      "set_prior",
      "set_sensitivity",
      "set_false_positive",
      "set_samples",
      "set_seed",
      "run_simulation",
      "reset_simulation",
      "restore_snapshot",
    ],
    conditionVerbs: withArg(
      "mode_is",
      "prior_near",
      "sensitivity_near",
      "false_positive_near",
      "posterior_near",
      "posterior_gte",
      "posterior_lte",
      "positive_rate_near",
      "samples_gte",
      "samples_lte",
      "observed_positive_rate_near",
      "observed_posterior_near",
    ),
    defaultConfig: {
      mode: "bayes",
      prior: 0.1,
      sensitivity: 0.9,
      falsePositive: 0.2,
      samples: 0,
      seed: 42,
    },
    defaultAssessmentCondition: "mode_is:bayes&&posterior_near:0.1667,0.01",
    defaultQuickChecks: [
      {
        id: "marble_bayes_posterior",
        prompt: "Set prior 1%, sensitivity 99%, false-positive rate 5% and inspect the posterior.",
        expectedCondition: "mode_is:bayes&&posterior_near:0.1667,0.01",
        hint: "P(D|+) = sensitivity * prior / P(+); most positive tests come from the much larger healthy group.",
      },
      {
        id: "marble_bayes_simulate",
        prompt: "Switch to simulation mode and run at least 500 trials with seed 42.",
        expectedCondition: "mode_is:simulation&&samples_gte:500",
        hint: "Raise the sample count; the observed frequency should approach the theoretical rate.",
      },
    ],
    generatePrompt: PROBABILITY_GENERATE_PROMPT,
    commandGuide: `probability-bayes: "set_mode" {mode}, "set_prior" {prior}, "set_sensitivity" {sensitivity}, "set_false_positive" {falsePositive}, "set_samples" {samples}, "set_seed" {seed}, "run_simulation" {samples?}, "reset_simulation" {}.`,
  },
  {
    id: "linear-algebra",
    name: "Linear Algebra Transform Lab",
    shortLabel: "Transform Lab",
    tagline: "See a matrix as a motion of the plane with determinant, area, eigenvectors, and composition order.",
    primarySubject: "math",
    modes: ["transform", "compose"],
    supportedActions: [
      "set_mode",
      "set_m00",
      "set_m01",
      "set_m10",
      "set_m11",
      "set_n00",
      "set_n01",
      "set_n10",
      "set_n11",
      "set_order",
      "restore_snapshot",
    ],
    conditionVerbs: [
      ...withArg(
        "mode_is",
        "m00_near",
        "m01_near",
        "m10_near",
        "m11_near",
        "determinant_near",
        "trace_near",
        "unit_square_area_near",
        "composition_order_is",
      ),
      ...noArg("basis_independent", "eigenvalue_real"),
    ],
    defaultConfig: {
      mode: "transform",
      m00: 1,
      m01: 0,
      m10: 0,
      m11: 1,
      n00: 0,
      n01: -1,
      n10: 1,
      n11: 0,
      order: "MN",
    },
    defaultAssessmentCondition:
      "mode_is:transform&&m00_near:1,0.05&&m01_near:1,0.05&&m10_near:0,0.05&&m11_near:1,0.05&&determinant_near:1,0.05",
    defaultQuickChecks: [
      {
        id: "marble_linalg_shear",
        prompt: "Build a shear that fixes (1,0) and sends (0,1) to (1,1), preserving area 1.",
        expectedCondition:
          "mode_is:transform&&m00_near:1,0.05&&m01_near:1,0.05&&m10_near:0,0.05&&m11_near:1,0.05&&determinant_near:1,0.05",
        hint: "Put the image of (1,0) in column 1 and the image of (0,1) in column 2: M = [[1,1],[0,1]].",
      },
      {
        id: "marble_linalg_eigen",
        prompt: "Make a diagonal stretch with trace 2.5, determinant 1, and real eigenvalues.",
        expectedCondition:
          "mode_is:transform&&trace_near:2.5,0.05&&determinant_near:1,0.05&&eigenvalue_real",
        hint: "Try M = [[2,0],[0,0.5]]: trace 2.5, det 1, discriminant 2.25 > 0.",
      },
      {
        id: "marble_linalg_compose",
        prompt: "Switch to compose mode and choose order MN (apply N first, then M).",
        expectedCondition: "mode_is:compose&&composition_order_is:MN",
        hint: "Compose mode shows M·N for MN and N·M for NM; matrix multiplication is order-sensitive.",
      },
    ],
    generatePrompt: LINEAR_ALGEBRA_GENERATE_PROMPT,
    commandGuide: `linear-algebra: "set_mode" {mode}, "set_m00" {m00}, "set_m01" {m01}, "set_m10" {m10}, "set_m11" {m11}, "set_n00" {n00}, "set_n01" {n01}, "set_n10" {n10}, "set_n11" {n11}, "set_order" {order}.`,
  },
  {
    id: "genetics",
    name: "Genetics & Pedigree Lab",
    shortLabel: "Genetics Lab",
    tagline: "Predict monohybrid inheritance with a Punnett square, seeded offspring, and pedigree evidence.",
    primarySubject: "science",
    modes: ["punnett", "pedigree"],
    supportedActions: [
      "set_mode",
      "set_parent1",
      "set_parent2",
      "set_inheritance_mode",
      "set_offspring_count",
      "set_seed",
      "run_simulation",
      "reset_simulation",
      "restore_snapshot",
    ],
    conditionVerbs: [
      ...withArg(
        "mode_is",
        "parent1_is",
        "parent2_is",
        "phenotype_ratio_near",
        "carrier_probability_near",
        "inheritance_mode_is",
        "affected_count_gte",
      ),
      ...noArg("punnett_complete"),
    ],
    defaultConfig: {
      mode: "punnett",
      parent1: "AA",
      parent2: "AA",
      inheritanceMode: "autosomal_recessive",
      offspringCount: 100,
      seed: 42,
    },
    defaultAssessmentCondition:
      "mode_is:punnett&&parent1_is:Aa&&parent2_is:Aa&&punnett_complete&&phenotype_ratio_near:3,0.1&&carrier_probability_near:0.667,0.01",
    defaultQuickChecks: [
      {
        id: "marble_genetics_punnett",
        prompt: "Cross Aa x Aa in Punnett mode and confirm the 3:1 phenotype ratio and 2/3 carrier probability among unaffected siblings.",
        expectedCondition:
          "mode_is:punnett&&parent1_is:Aa&&parent2_is:Aa&&punnett_complete&&phenotype_ratio_near:3,0.1&&carrier_probability_near:0.667,0.01",
        hint: "Set both parents to Aa; the four outcomes are AA, Aa, Aa, aa (3 dominant : 1 recessive).",
      },
      {
        id: "marble_genetics_pedigree",
        prompt: "Switch to pedigree mode and identify the inheritance pattern that fits two unaffected parents with an affected child.",
        expectedCondition: "mode_is:pedigree&&inheritance_mode_is:autosomal_recessive",
        hint: "An affected child from unaffected parents requires both parents to be carriers of a recessive allele.",
      },
      {
        id: "marble_genetics_simulate",
        prompt: "Stay in Punnett mode and simulate at least one affected offspring with a seeded run.",
        expectedCondition: "mode_is:punnett&&affected_count_gte:1",
        hint: "Raise the offspring count and choose a cross that can produce affected children (aa for recessive).",
      },
    ],
    generatePrompt: GENETICS_GENERATE_PROMPT,
    commandGuide: `genetics: "set_mode" {mode}, "set_parent1" {parent}, "set_parent2" {parent}, "set_inheritance_mode" {mode}, "set_offspring_count" {count}, "set_seed" {seed}, "run_simulation" {count?}, "reset_simulation" {}.`,
  },
  {
    id: "digital-logic",
    name: "Digital Logic Lab",
    shortLabel: "Logic Lab",
    tagline: "Wire AND, OR, NOT, and NAND gates, verify truth tables, and build XOR and a half adder.",
    primarySubject: "cs",
    modes: ["circuit"],
    supportedActions: [
      "add_gate",
      "remove_gate",
      "set_gate_kind",
      "set_gate_input",
      "set_wire",
      "set_input_a",
      "set_input_b",
      "toggle_input",
      "verify_truth_table",
      "set_preset",
      "clear_circuit",
      "restore_snapshot",
    ],
    conditionVerbs: [
      ...withArg("gate_count_lte", "output_is", "inputs_gte"),
      ...noArg(
        "implements_xor",
        "implements_half_adder",
        "nand_only",
        "truth_table_complete",
        "has_cycle",
      ),
    ],
    defaultConfig: {
      inputA: false,
      inputB: false,
      gates: [
        { id: "or1", kind: "OR", inputs: ["A", "B"] },
      ],
      wires: { out: "or1" },
      truthTableComplete: false,
    },
    defaultAssessmentCondition: "implements_xor&&truth_table_complete",
    defaultQuickChecks: [
      {
        id: "marble_logic_xor",
        prompt: "Build a circuit that implements XOR and verify all four truth-table rows.",
        expectedCondition: "implements_xor&&truth_table_complete",
        hint: "XOR = (A OR B) AND NOT(A AND B): add a NAND of A and B, invert it with NOT, then AND it with the OR.",
      },
      {
        id: "marble_logic_half_adder",
        prompt: "Turn the XOR circuit into a half adder with sum and carry outputs, then verify the table.",
        expectedCondition: "implements_half_adder&&truth_table_complete",
        hint: "Keep XOR as sum and add an AND(A, B) gate wired to carry.",
      },
      {
        id: "marble_logic_nand",
        prompt: "Implement XOR using only NAND gates and at most four gates, then verify the table.",
        expectedCondition: "implements_xor&&nand_only&&gate_count_lte:4&&truth_table_complete",
        hint: "Four NANDs suffice: n1 = NAND(A,B), n2 = NAND(A,n1), n3 = NAND(B,n1), n4 = NAND(n2,n3).",
      },
    ],
    generatePrompt: `Digital Logic Lab: gate-level combinational circuits with AND, OR, NOT, and NAND (no timing or hazards), at most 6 gates and inputs A/B. Use verbs: implements_xor (out matches XOR of A/B across all four rows), implements_half_adder (out is sum XOR and carry is A AND B, with carry wired), nand_only (all gates are NAND), gate_count_lte:N, truth_table_complete (learner ran verify_truth_table after editing; reset by edits), has_cycle (combinational loop exists), output_is:0 (current out is 0; use output_is:1 for 1), inputs_gte:N. Presets available: or_only, xor_no_carry, nand_xor_redundant. Assessment conditions should combine implements_* with truth_table_complete and gate caps where relevant.`,
    commandGuide: `digital-logic: "add_gate" {id, kind, inputs?}, "remove_gate" {id}, "set_gate_kind" {id, kind}, "set_gate_input" {id, index, source}, "set_wire" {name: "out"|"carry", source}, "set_input_a" {value}, "set_input_b" {value}, "verify_truth_table" {}, "set_preset" {preset}, "clear_circuit" {}.`,
  },
  {
    id: "algorithms",
    name: "Algorithm Traces Lab",
    shortLabel: "Algorithms Lab",
    tagline: "Step binary search, bubble sort, and BFS on fixed inputs and count comparisons, swaps, and visited nodes.",
    primarySubject: "cs",
    modes: ["binary_search", "bubble_sort", "bfs"],
    supportedActions: [
      "set_algorithm",
      "set_array",
      "set_target",
      "set_start",
      "step",
      "run_to_completion",
      "reset_trace",
      "restore_snapshot",
    ],
    conditionVerbs: [
      ...withArg(
        "algorithm_is",
        "comparisons_lte",
        "swaps_lte",
        "visited_count_lte",
        "complexity_is",
        "steps_gte",
      ),
      ...noArg("target_found", "array_sorted"),
    ],
    defaultConfig: {
      algorithm: "binary_search",
      array: [2, 5, 8, 12, 16, 23, 38, 56, 72, 91],
      target: 23,
      start: "A",
      steps: 0,
      comparisons: 0,
      swaps: 0,
      visited: [],
      found: false,
      complexity: "O(log n)",
    },
    defaultAssessmentCondition: "algorithm_is:binary_search&&target_found&&comparisons_lte:4",
    defaultQuickChecks: [
      {
        id: "marble_algo_binary",
        prompt: "Trace binary search for target 23 and find it in at most 4 comparisons.",
        expectedCondition: "algorithm_is:binary_search&&target_found&&comparisons_lte:4",
        hint: "Halve the range each probe: check the middle element and drop the half that cannot contain 23.",
      },
      {
        id: "marble_algo_sort",
        prompt: "Trace bubble sort until the array is sorted in at most 4 swaps.",
        expectedCondition: "algorithm_is:bubble_sort&&array_sorted&&swaps_lte:4",
        hint: "Compare adjacent pairs and swap out-of-order pairs; the 5-element array sorts in 4 swaps.",
      },
      {
        id: "marble_algo_bfs",
        prompt: "Run BFS from A until E is found while visiting at most 5 nodes.",
        expectedCondition: "algorithm_is:bfs&&target_found&&visited_count_lte:5",
        hint: "BFS explores in layers using a queue, visiting neighbours in alphabetical order.",
      },
    ],
    generatePrompt: `Algorithms Lab: deterministic step traces for binary_search, bubble_sort, and bfs on fixed fixtures (no timing or randomness, array length at most 32). Use verbs: algorithm_is (argument binary_search, bubble_sort, or bfs), target_found, comparisons_lte:N, swaps_lte:N, array_sorted (bubble_sort only), visited_count_lte:N (BFS discovery count), complexity_is (argument log_n, n_squared, or v_plus_e; token only, no parentheses), steps_gte:N. Assessment conditions should name the algorithm and a cost bound such as comparisons_lte or swaps_lte.`,
    commandGuide: `algorithms: "set_algorithm" {algorithm}, "set_array" {array}, "set_target" {target}, "set_start" {start}, "step" {}, "run_to_completion" {}, "reset_trace" {}.`,
  },
  {
    id: "sql-query",
    name: "SQL Query Lab",
    shortLabel: "SQL Lab",
    tagline: "Write SELECT queries against a fixed in-memory database, run them in a worker, and see expected-vs-actual rows.",
    primarySubject: "cs",
    modes: ["query"],
    supportedActions: [
      "set_query",
      "run_query",
      "reset_query",
      "restore_snapshot",
    ],
    conditionVerbs: [
      ...withArg(
        "row_count_lte",
        "columns_are",
        "query_count_lte",
        "error_is",
      ),
      ...noArg(
        "result_matches_expected",
        "uses_join",
        "uses_group_by",
        "uses_having",
        "uses_where",
        "uses_order_by",
        "no_select_star",
      ),
    ],
    defaultConfig: {
      query: "SELECT name, city FROM customers ORDER BY id;",
      resultRows: [],
      rowCount: 0,
      columns: [],
      error: null,
      queryCount: 0,
      usesJoin: false,
      usesGroupBy: false,
      usesHaving: false,
      usesWhere: false,
      usesOrderBy: false,
      usesSelectStar: false,
    },
    defaultAssessmentCondition:
      "result_matches_expected&&uses_where&&uses_order_by&&no_select_star",
    defaultQuickChecks: [
      {
        id: "marble_sql_filter",
        prompt: "Filter customers to Berlin and order by name without SELECT *.",
        expectedCondition: "result_matches_expected&&uses_where&&uses_order_by&&no_select_star",
        hint: "Use SELECT name, city FROM customers WHERE city = 'Berlin' ORDER BY name;",
      },
      {
        id: "marble_sql_join",
        prompt: "Join orders, customers, and products to show customer and product names in order id order.",
        expectedCondition: "result_matches_expected&&uses_join",
        hint: "Join orders to customers and products through customer_id and product_id, and ORDER BY o.id.",
      },
      {
        id: "marble_sql_group",
        prompt: "Group by category and keep categories with at least 3 units within 3 queries.",
        expectedCondition: "result_matches_expected&&uses_group_by&&uses_having&&query_count_lte:3",
        hint: "Join orders to products, GROUP BY category, and use HAVING SUM(quantity) >= 3.",
      },
    ],
    generatePrompt: `SQL Query Lab: a fixed in-memory SQLite database with customers(id, name, city), products(id, name, category, price), and orders(id, customer_id, product_id, quantity, order_date). Only one SELECT/WITH statement, at most 2000 characters, at most 500 rows and 20 columns. Use verbs: result_matches_expected (matches the topic's fixture result), row_count_lte:N, columns_are:col1,col2 (comma-separated), uses_join, uses_group_by, uses_having, uses_where, uses_order_by, no_select_star, query_count_lte:N (executions, not edits), error_is:message-token. Assessment conditions must combine result_matches_expected with clause checks.`,
    commandGuide: `sql-query: "set_query" {query}, "run_query" {query?}, "reset_query" {}.`,
  },
];

export const LAB_MANIFEST_BY_ID: Record<LabId, LabManifest> = Object.fromEntries(
  LAB_MANIFESTS.map((manifest) => [manifest.id, manifest]),
) as Record<LabId, LabManifest>;

/** Defaults for the Marble adapter; unknown keys fall back to python-trace. */
export function getLabManifest(labId: LabId): LabManifest {
  return LAB_MANIFEST_BY_ID[labId] ?? LAB_MANIFEST_BY_ID["python-trace"];
}
