import type { BeatTimeline } from "./beat-schema.ts";

export const TOPIC_PREVIEW_TIMELINES: Record<string, BeatTimeline> = {
  "py.vars.assignment": {
    lessonTitle: "Variable Binding & Reassignment",
    beats: [
      {
        beatId: "assign-1",
        speech: "When Python runs score = 10, it creates an integer object 10 on the heap and points the name score to it.",
        inkActions: [
          { tool: "clear_canvas", delayMs: 0 },
          { tool: "draw_text", id: "hdr_stack", x: 110, y: 70, text: "Stack Frame", size: "lg", color: "#0f172a", delayMs: 0 },
          { tool: "draw_text", id: "hdr_heap", x: 560, y: 70, text: "Heap Objects", size: "lg", color: "#0f172a", delayMs: 0 },
          { tool: "draw_box", id: "box_score", x: 110, y: 120, w: 150, h: 65, label: "score", color: "#0f172a", delayMs: 150, durationMs: 400 },
          { tool: "draw_box", id: "obj_10", x: 550, y: 120, w: 160, h: 65, label: "int: 10", color: "#0284c7", delayMs: 350, durationMs: 400 },
          { tool: "draw_arrow", id: "arr_score_10", from: [260, 152], to: [550, 152], color: "#0284c7", delayMs: 600, durationMs: 350 },
        ],
        labCommand: { action: "step_to_line", payload: { line: 1 } },
      },
      {
        beatId: "assign-2",
        speech: "Next, bonus = score copies the reference arrow so bonus also points to that same 10 object.",
        inkActions: [
          { tool: "draw_box", id: "box_bonus", x: 110, y: 240, w: 150, h: 65, label: "bonus", color: "#0f172a", delayMs: 100, durationMs: 400 },
          { tool: "draw_arrow", id: "arr_bonus_10", from: [260, 272], to: [550, 165], color: "#059669", delayMs: 400, durationMs: 400 },
        ],
        labCommand: { action: "step_to_line", payload: { line: 2 } },
      },
      {
        beatId: "assign-3",
        speech: "Now score = score + 5 creates a brand new 15 object and rebinds score. Notice bonus is untouched!",
        inkActions: [
          { tool: "draw_box", id: "obj_15", x: 550, y: 270, w: 160, h: 65, label: "int: 15", color: "#d97706", delayMs: 200, durationMs: 400 },
          { tool: "draw_arrow", id: "arr_score_10", from: [260, 152], to: [550, 300], label: "rebound", color: "#d97706", delayMs: 500, durationMs: 400 },
          { tool: "highlight", targetId: "obj_10", color: "#059669", delayMs: 800, durationMs: 900 },
        ],
        labCommand: { action: "step_to_line", payload: { line: 3 } },
      },
    ],
  },
  "py.vars.aliasing": {
    lessonTitle: "List Aliasing in Memory",
    beats: [
      {
        beatId: "alias-1",
        speech: "Line 1 allocates a single mutable list [1, 2] on the heap and binds variable a to its memory address.",
        inkActions: [
          { tool: "clear_canvas", delayMs: 0 },
          { tool: "draw_text", id: "hdr_s", x: 110, y: 70, text: "Stack Frame", size: "lg", color: "#0f172a", delayMs: 0 },
          { tool: "draw_text", id: "hdr_h", x: 540, y: 70, text: "Heap Memory", size: "lg", color: "#0f172a", delayMs: 0 },
          { tool: "draw_box", id: "var_a", x: 110, y: 130, w: 140, h: 65, label: "a", color: "#0f172a", delayMs: 150, durationMs: 400 },
          { tool: "draw_box", id: "heap_list", x: 520, y: 170, w: 260, h: 90, label: "list: [1, 2]", color: "#0284c7", delayMs: 350, durationMs: 400 },
          { tool: "draw_arrow", id: "arr_a", from: [250, 162], to: [520, 200], label: "ref", color: "#0284c7", delayMs: 600, durationMs: 350 },
        ],
        labCommand: { action: "step_to_line", payload: { line: 1 } },
      },
      {
        beatId: "alias-2",
        speech: "Assigning b = a does not clone the list. It creates a second label pointing to the exact same heap list!",
        inkActions: [
          { tool: "draw_box", id: "var_b", x: 110, y: 260, w: 140, h: 65, label: "b", color: "#0f172a", delayMs: 150, durationMs: 400 },
          { tool: "draw_arrow", id: "arr_b", from: [250, 292], to: [520, 230], label: "alias", color: "#059669", delayMs: 450, durationMs: 400 },
          { tool: "highlight", targetId: "heap_list", color: "#f59e0b", delayMs: 750, durationMs: 900 },
        ],
        labCommand: { action: "step_to_line", payload: { line: 2 } },
        pauseForLearner: {
          prompt: "Check the Memory Diagram in the Python Lab to verify a and b share one heap ID, then step forward.",
          expectedCondition: "aliased_same_heap:a,b",
        },
      },
      {
        beatId: "alias-3",
        speech: "When b.append(3) mutates the list in place, both a and b observe [1, 2, 3].",
        inkActions: [
          { tool: "draw_box", id: "heap_list", x: 520, y: 170, w: 260, h: 90, label: "list: [1, 2, 3]", color: "#d97706", delayMs: 150, durationMs: 450 },
          { tool: "draw_text", id: "note", x: 520, y: 310, text: "Same object mutated in place", size: "md", color: "#d97706", delayMs: 500 },
        ],
        labCommand: { action: "step_to_line", payload: { line: 3 } },
      },
    ],
  },
  "py.loops.for_trace": {
    lessonTitle: "Loop Accumulator Trace",
    beats: [
      {
        beatId: "loop-1",
        speech: "Before the loop starts, total is initialized to 0.",
        inkActions: [
          { tool: "clear_canvas", delayMs: 0 },
          { tool: "draw_box", id: "box_total", x: 120, y: 130, w: 180, h: 70, label: "total = 0", color: "#0f172a", delayMs: 100, durationMs: 400 },
          { tool: "draw_box", id: "box_iter", x: 460, y: 130, w: 340, h: 70, label: "items: [2, 4, 6]", color: "#0284c7", delayMs: 300, durationMs: 400 },
        ],
        labCommand: { action: "step_to_line", payload: { line: 1 } },
      },
      {
        beatId: "loop-2",
        speech: "Each pass rebinds n to the next item and updates total: 0 -> 2 -> 6 -> 12.",
        inkActions: [
          { tool: "draw_arrow", id: "arr_add1", from: [520, 200], to: [210, 320], label: "+2, +4, +6", color: "#059669", delayMs: 200, durationMs: 450 },
          { tool: "draw_box", id: "box_final", x: 120, y: 320, w: 180, h: 70, label: "total = 12", color: "#059669", delayMs: 600, durationMs: 400 },
          { tool: "highlight", targetId: "box_final", color: "#f59e0b", delayMs: 900, durationMs: 900 },
        ],
        labCommand: { action: "step_to_line", payload: { line: 4 } },
      },
    ],
  },
  "math.geo.circle_area": {
    lessonTitle: "Why Circle Area = pi * r^2",
    beats: [
      {
        beatId: "circle-1",
        speech: "Start with a circle split into 8 equal wedges. Its total perimeter around the rim is 2 * pi * r.",
        inkActions: [
          { tool: "clear_canvas", delayMs: 0 },
          { tool: "draw_box", id: "circle_card", x: 100, y: 120, w: 260, h: 110, label: "Circumference = 2πr", color: "#0284c7", delayMs: 100, durationMs: 450 },
          { tool: "draw_text", id: "half_note", x: 100, y: 270, text: "Half the wedges face UP, half face DOWN", size: "md", color: "#0f172a", delayMs: 450 },
        ],
        labCommand: { action: "set_slices", payload: { slices: 8 } },
      },
      {
        beatId: "circle-2",
        speech: "As we increase slices to 32, the alternating wedges interlock into a rectangle of width pi * r and height r.",
        inkActions: [
          { tool: "draw_arrow", id: "arr_unroll", from: [380, 175], to: [510, 175], label: "unroll N=32", color: "#059669", delayMs: 150, durationMs: 400 },
          { tool: "draw_box", id: "rect_card", x: 520, y: 110, w: 320, h: 130, label: "Area = (πr) × r = πr²", color: "#059669", delayMs: 450, durationMs: 450 },
          { tool: "highlight", targetId: "rect_card", color: "#f59e0b", delayMs: 850, durationMs: 900 },
        ],
        labCommand: { action: "set_slices", payload: { slices: 32 } },
      },
    ],
  },
  "math.alg.linear_slope": {
    lessonTitle: "Slope m and Intercept b",
    beats: [
      {
        beatId: "slope-1",
        speech: "In y = m*x + b, b anchors where the line crosses the vertical y-axis at x = 0.",
        inkActions: [
          { tool: "clear_canvas", delayMs: 0 },
          { tool: "draw_box", id: "b_box", x: 120, y: 130, w: 260, h: 90, label: "b = y-intercept (0, b)", color: "#0284c7", delayMs: 150, durationMs: 400 },
          { tool: "draw_box", id: "m_box", x: 500, y: 130, w: 290, h: 90, label: "m = rise / run tilt", color: "#d97706", delayMs: 450, durationMs: 400 },
        ],
        labCommand: { action: "set_intercept", payload: { intercept: 2 } },
      },
      {
        beatId: "slope-2",
        speech: "Flipping m negative tilts the line downward from left to right—every +1 step in x drops y by |m|.",
        inkActions: [
          { tool: "draw_arrow", id: "down_arr", from: [240, 290], to: [680, 440], label: "negative slope m = -1.5", color: "#dc2626", delayMs: 200, durationMs: 500 },
          { tool: "highlight", targetId: "m_box", color: "#dc2626", delayMs: 650, durationMs: 900 },
        ],
        labCommand: { action: "set_slope", payload: { slope: -1.5 } },
      },
    ],
  },
  "math.trig.unit_circle": {
    lessonTitle: "Sine & Cosine Projections",
    beats: [
      {
        beatId: "trig-1",
        speech: "Every point on the unit circle has coordinates (cos theta, sin theta) because hypotenuse r = 1.",
        inkActions: [
          { tool: "clear_canvas", delayMs: 0 },
          { tool: "draw_box", id: "cos_box", x: 120, y: 140, w: 280, h: 80, label: "x = cos(θ) horizontal", color: "#0284c7", delayMs: 150, durationMs: 400 },
          { tool: "draw_box", id: "sin_box", x: 520, y: 140, w: 280, h: 80, label: "y = sin(θ) vertical", color: "#059669", delayMs: 450, durationMs: 400 },
        ],
        labCommand: { action: "set_angle", payload: { angleDeg: 45 } },
      },
      {
        beatId: "trig-2",
        speech: "Rotating to 135 degrees places the point left of the y-axis, so cosine turns negative while sine stays positive.",
        inkActions: [
          { tool: "draw_box", id: "q2_box", x: 250, y: 290, w: 460, h: 90, label: "Quadrant II (135°): cos < 0, sin > 0", color: "#d97706", delayMs: 200, durationMs: 450 },
          { tool: "highlight", targetId: "q2_box", color: "#f59e0b", delayMs: 650, durationMs: 900 },
        ],
        labCommand: { action: "set_angle", payload: { angleDeg: 135 } },
      },
    ],
  },
  "py.lists.slicing": {
    lessonTitle: "List Slicing Copies vs Aliasing",
    beats: [
      {
        beatId: "slice-1",
        speech: "a[:] creates a brand-new outer list container on the heap, unlike b = a which shares the original ID.",
        inkActions: [
          { tool: "clear_canvas", delayMs: 0 },
          { tool: "draw_box", id: "box_a", x: 110, y: 120, w: 130, h: 60, label: "a", color: "#0f172a", delayMs: 100, durationMs: 350 },
          { tool: "draw_box", id: "heap_a", x: 520, y: 110, w: 240, h: 70, label: "[1, 2, 3]", color: "#0284c7", delayMs: 250, durationMs: 400 },
          { tool: "draw_arrow", id: "arr_a", from: [240, 150], to: [520, 145], color: "#0284c7", delayMs: 450, durationMs: 350 },
        ],
        labCommand: { action: "step_to_line", payload: { line: 1 } },
      },
      {
        beatId: "slice-2",
        speech: "Mutating b[0] = 99 updates only the sliced copy, leaving list a completely untouched.",
        inkActions: [
          { tool: "draw_box", id: "box_b", x: 110, y: 260, w: 130, h: 60, label: "b", color: "#0f172a", delayMs: 100, durationMs: 350 },
          { tool: "draw_box", id: "heap_b", x: 520, y: 250, w: 240, h: 70, label: "[99, 2, 3]", color: "#059669", delayMs: 300, durationMs: 400 },
          { tool: "draw_arrow", id: "arr_b", from: [240, 290], to: [520, 285], label: "new copy", color: "#059669", delayMs: 500, durationMs: 350 },
        ],
        labCommand: { action: "step_to_line", payload: { line: 4 } },
      },
    ],
  },
  "py.control.if_filter": {
    lessonTitle: "Conditional Filtering in Loops",
    beats: [
      {
        beatId: "filter-1",
        speech: "Each pass tests if n >= 5. Items 2 and 4 fail the branch check, so kept stays unchanged.",
        inkActions: [
          { tool: "clear_canvas", delayMs: 0 },
          { tool: "draw_box", id: "in_list", x: 100, y: 130, w: 270, h: 75, label: "input: [2, 7, 4, 9]", color: "#0f172a", delayMs: 100, durationMs: 400 },
          { tool: "draw_box", id: "gate_box", x: 430, y: 130, w: 170, h: 75, label: "if n >= 5?", color: "#d97706", delayMs: 350, durationMs: 400 },
        ],
        labCommand: { action: "step_to_line", payload: { line: 3 } },
      },
      {
        beatId: "filter-2",
        speech: "Only 7 and 9 satisfy the condition, producing the filtered list [7, 9].",
        inkActions: [
          { tool: "draw_arrow", id: "pass_arr", from: [600, 168], to: [710, 168], label: "True", color: "#059669", delayMs: 150, durationMs: 350 },
          { tool: "draw_box", id: "out_list", x: 710, y: 130, w: 190, h: 75, label: "kept = [7, 9]", color: "#059669", delayMs: 400, durationMs: 400 },
        ],
        labCommand: { action: "step_to_line", payload: { line: 5 } },
      },
    ],
  },
  "sci.phys.projectile_arc": {
    lessonTitle: "Why 45° Maximizes Horizontal Range",
    beats: [
      {
        beatId: "proj-1",
        speech: "Launch speed splits into horizontal vx = v0 cos(theta) and vertical vy0 = v0 sin(theta).",
        inkActions: [
          { tool: "clear_canvas", delayMs: 0 },
          { tool: "draw_box", id: "vx_box", x: 110, y: 130, w: 280, h: 80, label: "vx = v₀ cos(θ) (steady)", color: "#059669", delayMs: 150, durationMs: 400 },
          { tool: "draw_box", id: "vy_box", x: 510, y: 130, w: 300, h: 80, label: "vy0 = v₀ sin(θ) (flight time)", color: "#d97706", delayMs: 400, durationMs: 400 },
        ],
        labCommand: { action: "set_angle", payload: { angleDeg: 25 } },
      },
      {
        beatId: "proj-2",
        speech: "At 45 degrees, horizontal speed and airtime balance perfectly so Range = v0^2 / g hits its peak.",
        inkActions: [
          { tool: "draw_arrow", id: "balance_arr", from: [390, 170], to: [510, 170], color: "#0284c7", delayMs: 150, durationMs: 350 },
          { tool: "draw_box", id: "peak_range", x: 250, y: 290, w: 460, h: 90, label: "45° Balances Airtime × Horizontal Speed", color: "#0284c7", delayMs: 350, durationMs: 450 },
          { tool: "highlight", targetId: "peak_range", color: "#f59e0b", delayMs: 750, durationMs: 900 },
        ],
        labCommand: { action: "set_angle", payload: { angleDeg: 45 } },
      },
    ],
  },
  "sci.phys.pendulum_energy": {
    lessonTitle: "Pendulum Period & Energy Exchange",
    beats: [
      {
        beatId: "pend-1",
        speech: "At release height, energy is 100% Potential Energy. At the bottom, it converts completely into Kinetic Energy.",
        inkActions: [
          { tool: "clear_canvas", delayMs: 0 },
          { tool: "draw_box", id: "pe_box", x: 120, y: 130, w: 250, h: 80, label: "Top of Swing: Max PE", color: "#d97706", delayMs: 150, durationMs: 400 },
          { tool: "draw_box", id: "ke_box", x: 540, y: 130, w: 260, h: 80, label: "Bottom Center: Max KE", color: "#059669", delayMs: 450, durationMs: 400 },
          { tool: "draw_arrow", id: "swap_arr", from: [370, 170], to: [540, 170], label: "PE ↔ KE", color: "#0284c7", delayMs: 700, durationMs: 350 },
        ],
        labCommand: { action: "set_length", payload: { lengthM: 1.5 } },
      },
      {
        beatId: "pend-2",
        speech: "Longer rod length L increases the arc distance, stretching the oscillation period T = 2*pi*sqrt(L/g).",
        inkActions: [
          { tool: "draw_box", id: "period_box", x: 250, y: 290, w: 460, h: 85, label: "T = 2π √(L / g)  (longer L → slower swing)", color: "#0284c7", delayMs: 200, durationMs: 450 },
        ],
        labCommand: { action: "set_length", payload: { lengthM: 3.2 } },
      },
    ],
  },
  "sci.phys.wave_interference": {
    lessonTitle: "Constructive & Destructive Interference",
    beats: [
      {
        beatId: "wave-1",
        speech: "At 0 degrees phase difference, crests line up with crests and add together to double the amplitude.",
        inkActions: [
          { tool: "clear_canvas", delayMs: 0 },
          { tool: "draw_box", id: "in_phase", x: 120, y: 130, w: 320, h: 85, label: "φ = 0° → Constructive (2×)", color: "#059669", delayMs: 150, durationMs: 400 },
        ],
        labCommand: { action: "set_phase", payload: { phaseDeg: 0 } },
      },
      {
        beatId: "wave-2",
        speech: "Shifting Wave 2 by 180 degrees aligns every crest with a trough, canceling the combined wave flat.",
        inkActions: [
          { tool: "draw_box", id: "out_phase", x: 520, y: 130, w: 340, h: 85, label: "φ = 180° → Destructive (0)", color: "#d97706", delayMs: 200, durationMs: 450 },
          { tool: "highlight", targetId: "out_phase", color: "#dc2626", delayMs: 650, durationMs: 900 },
        ],
        labCommand: { action: "set_phase", payload: { phaseDeg: 180 } },
      },
    ],
  },
};

export const PLAYGROUND_DEMO_TIMELINE: BeatTimeline = TOPIC_PREVIEW_TIMELINES["py.vars.aliasing"];

export function getPreviewTimelineForTopic(topic: {
  id: string;
  title: string;
  description: string;
  assessmentPrompt: string;
}): BeatTimeline {
  const existing = TOPIC_PREVIEW_TIMELINES[topic.id];
  if (existing) return existing;

  return {
    lessonTitle: topic.title,
    beats: [
      {
        beatId: `${topic.id}-intro-1`,
        speech: `${topic.title}. ${topic.description}`,
        inkActions: [
          { tool: "clear_canvas", delayMs: 0 },
          {
            tool: "draw_box",
            id: "topic_title_box",
            x: 120,
            y: 120,
            w: 760,
            h: 120,
            label: topic.title,
            color: "#0284c7",
            delayMs: 100,
            durationMs: 450,
          },
          {
            tool: "draw_text",
            id: "topic_goal_note",
            x: 120,
            y: 290,
            text: `Mastery goal: ${topic.assessmentPrompt.slice(0, 72)}`,
            size: "md",
            color: "#0f172a",
            delayMs: 450,
          },
        ],
      },
    ],
  };
}
