import type { LabId } from "../curriculum/schema.ts";

export interface LabStateSnapshot {
  labId: string;
  summaryText: string;
  structuredState: Record<string, unknown>;
  lastUserAction?: string;
  error?: string | null;
}

export interface LabController {
  executeCommand(action: string, payload: Record<string, unknown>): void;
  getSnapshot(): LabStateSnapshot;
  checkCondition(expectedCondition: string): boolean;
}

export interface LabMetadata {
  id: LabId;
  name: string;
  tagline: string;
  supportedActions: string[];
}

export const LAB_METADATA: Record<LabId, LabMetadata> = {
  "python-trace": {
    id: "python-trace",
    name: "Python Memory & Trace Lab",
    tagline: "Deterministic line-by-line execution with call-stack frames and heap reference pointers.",
    supportedActions: [
      "load_code",
      "run_trace",
      "step_to_line",
      "step_forward",
      "step_back",
      "restore_snapshot",
    ],
  },
  "visual-math": {
    id: "visual-math",
    name: "Visual Math Canvas",
    tagline: "Geometric slicing, slope-intercept explorer, unit circle projection, and calculus explorer.",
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
  },
  "physics-motion": {
    id: "physics-motion",
    name: "Physics & Wave Simulator",
    tagline: "Kinematics, pendulum energy, wave superposition, and elastic/inelastic collisions.",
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
  },
  "electronics-circuit": {
    id: "electronics-circuit",
    name: "Electronics & Digital Logic Lab",
    tagline: "DC series/parallel circuit sandbox plus logic-gate and truth-table builder.",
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
  },
  "stats-data": {
    id: "stats-data",
    name: "Statistics & Data Lab",
    tagline: "Normal distribution z-score tails and live least-squares regression with outliers.",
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
  },
  "music-theory": {
    id: "music-theory",
    name: "Music Theory & Ear Training Lab",
    tagline: "Web Audio piano, Circle of Fifths, intervals, triads, and chord progressions.",
    supportedActions: [
      "select_note",
      "select_key",
      "play_interval",
      "play_triad",
      "play_progression",
      "stop_audio",
      "restore_snapshot",
    ],
  },
  "economics-sim": {
    id: "economics-sim",
    name: "Economics & Game Theory Lab",
    tagline: "Supply & demand equilibrium with surplus shading plus 2×2 Nash equilibrium solver.",
    supportedActions: [
      "set_mode",
      "set_demand_shift",
      "set_supply_shift",
      "set_payoffs",
      "restore_snapshot",
    ],
  },
  "general-ink": {
    id: "general-ink",
    name: "General Ink & Image Annotation Studio",
    tagline: "Open-ended reflection whiteboard and learner-owned image annotation fallback.",
    supportedActions: ["set_reflection", "restore_snapshot"],
  },
};

export const ALL_LAB_IDS: LabId[] = Object.keys(LAB_METADATA) as LabId[];
