import { type DependencyEdge, type Topic, TopicSchema, DependencyEdgeSchema } from "../schema.ts";

const RAW_TOPICS: Topic[] = [
  {
    id: "py.vars.assignment",
    slug: "python-variables-assignment",
    title: "Variable Binding & Reassignment",
    subject: "python",
    type: "conceptual",
    ageRange: [12, 99],
    description:
      "Understand how Python variables bind names in the stack frame to value objects on the heap—and why rebinding a name never mutates an integer.",
    labId: "python-trace",
    initialLabConfig: {
      code: `score = 10\nbonus = score\nscore = score + 5\nprint(score, bonus)`,
      targetLine: 3,
    },
    evidence: [
      "Trace execution past line 3 so score rebinds to 15 while bonus stays bound to 10.",
      "Observe stack-to-heap pointers separating after integer reassignment.",
    ],
    misconceptions: [
      "Thinking bonus = score creates a permanent live link between the two variable names.",
      "Assuming x = x + 5 mutates the original 10 object in place rather than rebinding x to 15.",
    ],
    assessmentPrompt:
      "Step to the final line and verify that `score` points to `15` while `bonus` still points to `10`.",
    assessmentCondition: "var_equals:score=15&&var_equals:bonus=10",
    sampleQuestion: "Why didn't bonus change to 15 when score changed?",
    quickChecks: [
      {
        id: "step_past_rebinding",
        prompt: "Step forward to line 3 so `score` is rebound to `15`.",
        expectedCondition: "var_equals:score=15",
        hint: "Use Step Forward until the highlight passes `score = score + 5`.",
      },
      {
        id: "run_to_end",
        prompt: "Step to the final `print` line and confirm stdout shows `15 10`.",
        expectedCondition: "stdout_contains:15 10",
        hint: "Step one more line to execute `print(score, bonus)`.",
      },
    ],
  },
  {
    id: "py.vars.aliasing",
    slug: "python-list-aliasing",
    title: "List Aliasing & Shared Heap Objects",
    subject: "python",
    type: "representational",
    ageRange: [13, 99],
    description:
      "See why assigning one list variable to another (`b = a`) shares the exact same heap object, so mutating `b` changes `a` too.",
    labId: "python-trace",
    initialLabConfig: {
      code: `a = [1, 2]\nb = a\nb.append(3)\nprint(a)`,
      targetLine: 3,
    },
    evidence: [
      "Trace `b = a` and confirm both stack names share the same heap object ID.",
      "Step through `b.append(3)` and observe `[1, 2, 3]` reflected through `a`.",
    ],
    misconceptions: [
      "Believing `b = a` copies the list elements into a brand-new list in memory.",
      "Confusing `.append(3)` (in-place heap mutation) with `b = b + [3]` (rebinding to a new list).",
    ],
    assessmentPrompt:
      "Run the trace to line 3+ so `a` and `b` share the same heap list `[1, 2, 3]`, or modify the code with `b = a.copy()` to break aliasing.",
    assessmentCondition: "(aliased_same_heap:a,b&&var_len:a=3)||distinct_heap:a,b",
    sampleQuestion: "Why did changing b also change a?",
    quickChecks: [
      {
        id: "create_alias",
        prompt: "Step through `b = a` and check that `a` and `b` point to the same heap ID.",
        expectedCondition: "aliased_same_heap:a,b",
        hint: "Step to line 2 (`b = a`) and watch the two stack arrows meet at one heap box.",
      },
      {
        id: "mutate_shared",
        prompt: "Step past `b.append(3)` so the shared list holds 3 items.",
        expectedCondition: "var_len:a=3",
        hint: "Step onto line 4 (`print(a)`) after `.append(3)` executes.",
      },
    ],
  },
  {
    id: "py.loops.for_trace",
    slug: "python-for-loop-tracing",
    title: "Tracing Loops & Accumulators",
    subject: "python",
    type: "procedural",
    ageRange: [12, 99],
    description:
      "Follow every iteration of a `for` loop as the loop variable rebinds and an accumulator list or total grows step by step.",
    labId: "python-trace",
    initialLabConfig: {
      code: `total = 0\nfor n in [2, 4, 6]:\n    total = total + n\nprint(total)`,
      targetLine: 3,
    },
    evidence: [
      "Observe `n` rebinding across `[2, 4, 6]` in each iteration.",
      "Confirm `total` reaches `12` by the end of the loop.",
    ],
    misconceptions: [
      "Assuming `total = total + n` runs once instead of once per element in the iterable.",
      "Off-by-one confusion about the value of the loop variable after the final iteration.",
    ],
    assessmentPrompt:
      "Step through the entire `for` loop until `total` equals `12` and stdout prints `12`.",
    assessmentCondition: "var_equals:total=12&&stdout_contains:12",
    sampleQuestion: "How does total change on each pass of the for loop?",
    quickChecks: [
      {
        id: "mid_loop",
        prompt: "Step into the loop until `total` equals `6` (after adding 2 and 4).",
        expectedCondition: "var_equals:total=6",
        hint: "Keep stepping forward until the second addition completes.",
      },
      {
        id: "final_sum",
        prompt: "Finish the loop so `total` reaches `12`.",
        expectedCondition: "var_equals:total=12",
        hint: "Step through the final iteration (`n = 6`).",
      },
    ],
  },
  {
    id: "math.geo.circle_area",
    slug: "circle-area-unrolling",
    title: "Circle Area by Slice Unrolling",
    subject: "math",
    type: "representational",
    ageRange: [11, 99],
    description:
      "Slice a circle into finer and finer wedges and unroll them into an alternating rectangle of height `r` and width `πr` to see why Area = πr².",
    labId: "visual-math",
    initialLabConfig: {
      mode: "circle-slice",
      slices: 8,
      radius: 3,
    },
    evidence: [
      "Increase the slice count to at least 24 wedges so the bumpy edge flattens toward a true rectangle.",
      "Connect the unrolled rectangle height `r` and base `πr` to `Area = πr²`.",
    ],
    misconceptions: [
      "Confusing circumference `2πr` with the base of the unrolled wedge rectangle (`πr`, because half the wedges point up and half point down).",
      "Thinking area grows linearly with radius rather than quadratically (`r²`).",
    ],
    assessmentPrompt:
      "Slide the slice count to 32 or higher to flatten the unrolled rectangle and inspect its `πr × r` dimensions.",
    assessmentCondition: "slices_gte:32",
    sampleQuestion: "Why is the unrolled rectangle width pi * r instead of 2 * pi * r?",
    quickChecks: [
      {
        id: "double_slices",
        prompt: "Drag the Slices slider to at least 16 wedges.",
        expectedCondition: "slices_gte:16",
        hint: "Watch how the scalloped top and bottom edges flatten as N grows.",
      },
      {
        id: "limit_rectangle",
        prompt: "Increase Slices to 32+ to approach the smooth rectangle limit.",
        expectedCondition: "slices_gte:32",
        hint: "Drag the Slices slider up to 32 or 48.",
      },
    ],
  },
  {
    id: "math.alg.linear_slope",
    slug: "linear-slope-intercept",
    title: "Slope & Y-Intercept Dynamics",
    subject: "math",
    type: "conceptual",
    ageRange: [11, 99],
    description:
      "Explore `y = mx + b` on a live coordinate plane: see how `m` tilts the rise-over-run triangle while `b` shifts the line vertically.",
    labId: "visual-math",
    initialLabConfig: {
      mode: "linear-slope",
      slope: 1.5,
      intercept: 1,
    },
    evidence: [
      "Adjust slope `m` to observe positive, zero, and negative tilt.",
      "Set a negative slope with a positive y-intercept to predict where the line crosses both axes.",
    ],
    misconceptions: [
      "Mixing up slope (`m`, rate of change) with y-intercept (`b`, starting height at `x = 0`).",
      "Assuming a steeper negative slope like `m = -3` is 'smaller' in steepness rather than steeper downward.",
    ],
    assessmentPrompt:
      "Configure a downward-sloping line with slope `m <= -1` and y-intercept `b >= 2`.",
    assessmentCondition: "slope_lte:-1&&intercept_gte:2",
    sampleQuestion: "What changes on the graph when I make m negative?",
    quickChecks: [
      {
        id: "negative_slope",
        prompt: "Set slope `m` to a negative value (`m <= -1`).",
        expectedCondition: "slope_lte:-1",
        hint: "Drag the Slope (m) slider to the left past 0 into negative numbers.",
      },
      {
        id: "lift_intercept",
        prompt: "Raise the y-intercept `b` to at least `2`.",
        expectedCondition: "intercept_gte:2",
        hint: "Slide Intercept (b) up to 2 or higher.",
      },
    ],
  },
  {
    id: "math.trig.unit_circle",
    slug: "unit-circle-sine-cosine",
    title: "Unit Circle: Sine & Cosine Projections",
    subject: "math",
    type: "representational",
    ageRange: [14, 99],
    description:
      "Rotate an angle `θ` around the unit circle (radius = 1) and watch `cos(θ)` project onto the x-axis while `sin(θ)` projects onto the y-axis.",
    labId: "visual-math",
    initialLabConfig: {
      mode: "unit-circle",
      angleDeg: 45,
    },
    evidence: [
      "Scrub `θ` across quadrants to see `sin(θ)` and `cos(θ)` change signs independently.",
      "Locate Quadrant II (`90° < θ < 180°`) where `cos(θ) < 0` and `sin(θ) > 0`.",
    ],
    misconceptions: [
      "Swapping `x = cos(θ)` and `y = sin(θ)` on the unit circle.",
      "Thinking `sin(θ)` and `cos(θ)` must always stay positive.",
    ],
    assessmentPrompt:
      "Rotate `θ` into Quadrant II (between `120°` and `165°`) so cosine is negative while sine stays positive.",
    assessmentCondition: "angle_between:120,165",
    sampleQuestion: "Why does cosine turn negative past 90 degrees while sine stays positive?",
    quickChecks: [
      {
        id: "reach_90",
        prompt: "Rotate angle `θ` past `90°` into Quadrant II.",
        expectedCondition: "angle_between:95,175",
        hint: "Scrub the Angle (θ) slider past 90°.",
      },
      {
        id: "quadrant_two_target",
        prompt: "Dial `θ` between `120°` and `165°` and compare the horizontal vs vertical legs.",
        expectedCondition: "angle_between:120,165",
        hint: "Set Angle (θ) between 120° and 165°.",
      },
    ],
  },
  {
    id: "py.lists.slicing",
    slug: "python-list-slicing",
    title: "List Slicing vs Reference Aliasing",
    subject: "python",
    type: "representational",
    ageRange: [13, 99],
    description:
      "Compare `b = a[:]` (shallow copy) against `b = a` (alias) on the heap so mutating `b[0]` leaves `a` intact.",
    labId: "python-trace",
    initialLabConfig: {
      code: `a = [1, 2, 3]\nb = a[:]\nb[0] = 99\nprint(a, b)`,
      targetLine: 3,
    },
    evidence: [
      "Verify `a` and `b` point to two distinct heap addresses after slicing.",
      "Mutate `b[0] = 99` and observe `a` remains `[1, 2, 3]`.",
    ],
    misconceptions: [
      "Thinking `a[:]` creates an alias pointing to the exact same outer list as `a`.",
      "Assuming `b[0] = 99` will mutate `a` even when `b` was created via slicing.",
    ],
    assessmentPrompt:
      "Step to the final line so `a` stays `[1, 2, 3]` and `b` becomes `[99, 2, 3]` on distinct heap objects.",
    assessmentCondition: "distinct_heap:a,b&&var_equals:a=[1, 2, 3]&&var_equals:b=[99, 2, 3]",
    sampleQuestion: "Why does b = a[:] protect list a when b[0] changes?",
    quickChecks: [
      {
        id: "distinct_slice",
        prompt: "Step past `b = a[:]` and confirm `a` and `b` have separate heap IDs.",
        expectedCondition: "distinct_heap:a,b",
        hint: "Step to line 3 (`b[0] = 99`) and inspect the two separate heap boxes.",
      },
      {
        id: "mutate_slice_only",
        prompt: "Finish `b[0] = 99` so `b` is `[99, 2, 3]` while `a` stays `[1, 2, 3]`.",
        expectedCondition: "var_equals:a=[1, 2, 3]&&var_equals:b=[99, 2, 3]",
        hint: "Step through line 3 and line 4.",
      },
    ],
  },
  {
    id: "py.control.if_filter",
    slug: "python-conditional-filtering",
    title: "Conditional Filtering Inside Loops",
    subject: "python",
    type: "procedural",
    ageRange: [12, 99],
    description:
      "Trace how an `if` branch gates which elements inside a `for` loop get appended into a filtered result list.",
    labId: "python-trace",
    initialLabConfig: {
      code: `kept = []\nfor n in [2, 7, 4, 9]:\n    if n >= 5:\n        kept.append(n)\nprint(kept)`,
      targetLine: 4,
    },
    evidence: [
      "Watch `if n >= 5:` skip `2` and `4` while appending `7` and `9`.",
      "Confirm final `kept` list is `[7, 9]`.",
    ],
    misconceptions: [
      "Assuming `kept.append(n)` runs on every loop pass regardless of the `if` condition.",
      "Forgetting that `kept = []` must be initialized before the loop rather than inside it.",
    ],
    assessmentPrompt:
      "Step through the loop until `kept` equals `[7, 9]` and stdout prints `[7, 9]`.",
    assessmentCondition: "var_equals:kept=[7, 9]&&stdout_contains:[7, 9]",
    sampleQuestion: "Why were 2 and 4 skipped from kept?",
    quickChecks: [
      {
        id: "first_match",
        prompt: "Step until `7` is appended so `kept` equals `[7]`.",
        expectedCondition: "var_equals:kept=[7]",
        hint: "Step past `n = 2` into the `n = 7` pass.",
      },
      {
        id: "filter_complete",
        prompt: "Complete the loop so `kept` equals `[7, 9]`.",
        expectedCondition: "var_equals:kept=[7, 9]",
        hint: "Step through `n = 9` to the final `print(kept)` line.",
      },
    ],
  },
  {
    id: "sci.phys.projectile_arc",
    slug: "projectile-motion-range",
    title: "Projectile Kinematics & 45° Max Range",
    subject: "science",
    type: "representational",
    ageRange: [13, 99],
    description:
      "Launch projectiles under adjustable angle, speed, and gravity to see why horizontal velocity stays constant while gravity pulls vertical velocity down.",
    labId: "physics-motion",
    initialLabConfig: {
      mode: "projectile",
      speed: 28,
      angleDeg: 25,
      gravity: 9.8,
    },
    evidence: [
      "Observe horizontal velocity `vx` stays constant throughout flight.",
      "Tune launch angle near `45°` to maximize horizontal range on level ground.",
    ],
    misconceptions: [
      "Thinking a steeper angle like `75°` always travels farther horizontally.",
      "Assuming horizontal speed slows down due to gravity in idealized projectile motion.",
    ],
    assessmentPrompt:
      "Tune Launch Angle near `45°` (`41°–49°`) with enough speed so Range reaches at least `70 m`.",
    assessmentCondition: "angle_near:45,4&&range_gte:70",
    sampleQuestion: "Why does 45 degrees maximize projectile range on flat ground?",
    quickChecks: [
      {
        id: "near_45",
        prompt: "Set Launch Angle between `41°` and `49°`.",
        expectedCondition: "angle_near:45,4",
        hint: "Drag Launch Angle (θ) close to 45°.",
      },
      {
        id: "long_range",
        prompt: "Achieve a horizontal Range of at least `70 m`.",
        expectedCondition: "range_gte:70",
        hint: "Keep Launch Angle near 45° and speed around 28+ m/s.",
      },
    ],
  },
  {
    id: "sci.phys.pendulum_energy",
    slug: "pendulum-energy-conservation",
    title: "Pendulum Period & Energy Conservation",
    subject: "science",
    type: "conceptual",
    ageRange: [13, 99],
    description:
      "Scrub or animate a swinging pendulum to watch Potential Energy convert smoothly into Kinetic Energy and explore how rod length governs period.",
    labId: "physics-motion",
    initialLabConfig: {
      mode: "pendulum",
      lengthM: 1.0,
      releaseDeg: 35,
      gravity: 9.8,
    },
    evidence: [
      "Observe PE peaking at swing endpoints while KE peaks at the bottom.",
      "Increase rod length `L` to lengthen oscillation period `T = 2π√(L/g)`.",
    ],
    misconceptions: [
      "Thinking a larger release angle dramatically speeds up the pendulum period.",
      "Assuming Potential Energy and Kinetic Energy both peak at the bottom of the arc.",
    ],
    assessmentPrompt:
      "Increase Rod Length `L >= 2.5 m` so the pendulum period `T` reaches at least `3.1 s`.",
    assessmentCondition: "length_gte:2.5&&period_gte:3.1",
    sampleQuestion: "Why does lengthening the pendulum rod slow down its swing period?",
    quickChecks: [
      {
        id: "long_rod",
        prompt: "Extend Rod Length (L) to at least `2.5 m`.",
        expectedCondition: "length_gte:2.5",
        hint: "Slide Rod Length (L) right to 2.5 m or higher.",
      },
      {
        id: "slow_period",
        prompt: "Reach a Period `T >= 3.1 s`.",
        expectedCondition: "period_gte:3.1",
        hint: "Longer rods produce slower oscillations.",
      },
    ],
  },
  {
    id: "sci.phys.wave_interference",
    slug: "wave-superposition-interference",
    title: "Wave Superposition & Phase Cancellation",
    subject: "science",
    type: "representational",
    ageRange: [14, 99],
    description:
      "Add two traveling sine waves in real time and shift phase `φ` to witness constructive 2× amplification and destructive `180°` cancellation.",
    labId: "physics-motion",
    initialLabConfig: {
      mode: "waves",
      freq1: 1.0,
      freq2: 1.0,
      phaseDeg: 45,
    },
    evidence: [
      "Align frequencies `f1 = f2` and test `0°` constructive vs `180°` destructive interference.",
      "Verify two identical waves offset by half a cycle sum to zero everywhere.",
    ],
    misconceptions: [
      "Thinking overlapping waves permanently destroy each other rather than adding linearly point-by-point.",
      "Confusing `360°` phase shift (in-phase) with `180°` phase shift (inverted cancellation).",
    ],
    assessmentPrompt:
      "Keep frequencies matched (`f1 = f2 = 1.0 Hz`) and dial Phase Shift `φ` near `180°` (`165°–195°`) for destructive cancellation.",
    assessmentCondition: "freq_match&&phase_near:180,15",
    sampleQuestion: "Why do two identical waves cancel flat at 180 degrees phase shift?",
    quickChecks: [
      {
        id: "matched_freq",
        prompt: "Match Wave 2 frequency (`f2 = 1.0 Hz`) to Wave 1.",
        expectedCondition: "freq_match",
        hint: "Keep Wave 2 Frequency at 1.0 Hz.",
      },
      {
        id: "destructive_phase",
        prompt: "Shift Phase (φ) near `180°` to cancel the sum wave flat.",
        expectedCondition: "phase_near:180,15",
        hint: "Drag Phase Shift (φ) to 180° or click Cancel Out (180°).",
      },
    ],
  },
];

const RAW_EDGES: DependencyEdge[] = [
  {
    topicId: "py.vars.aliasing",
    prerequisiteId: "py.vars.assignment",
    strength: "hard",
    reason: "Understanding heap aliasing (`b = a`) requires first knowing how variable names bind to objects.",
  },
  {
    topicId: "py.lists.slicing",
    prerequisiteId: "py.vars.aliasing",
    strength: "hard",
    reason: "Appreciating why slicing creates a fresh outer list builds directly on understanding list aliasing.",
  },
  {
    topicId: "py.loops.for_trace",
    prerequisiteId: "py.vars.assignment",
    strength: "hard",
    reason: "Tracing an accumulator (`total = total + n`) depends on variable rebinding.",
  },
  {
    topicId: "py.control.if_filter",
    prerequisiteId: "py.loops.for_trace",
    strength: "hard",
    reason: "Conditional filtering combines `for` loop iteration with branching checks on each element.",
  },
  {
    topicId: "math.trig.unit_circle",
    prerequisiteId: "math.geo.circle_area",
    strength: "soft",
    reason: "Familiarity with circle radius geometry helps interpret the unit circle (r = 1).",
  },
  {
    topicId: "math.trig.unit_circle",
    prerequisiteId: "math.alg.linear_slope",
    strength: "hard",
    reason: "Reading `(cos θ, sin θ)` coordinates builds directly on coordinate plane axes and signs.",
  },
  {
    topicId: "sci.phys.projectile_arc",
    prerequisiteId: "math.trig.unit_circle",
    strength: "soft",
    reason: "Decomposing launch speed into `(v0 cos θ, v0 sin θ)` uses unit-circle trigonometry.",
  },
  {
    topicId: "sci.phys.pendulum_energy",
    prerequisiteId: "sci.phys.projectile_arc",
    strength: "hard",
    reason: "Pendulum dynamics extends gravitational acceleration and motion analysis.",
  },
  {
    topicId: "sci.phys.wave_interference",
    prerequisiteId: "sci.phys.pendulum_energy",
    strength: "soft",
    reason: "Harmonic oscillation builds intuition for periodic wave phase and frequency.",
  },
];

export const SEED_TOPICS: Topic[] = RAW_TOPICS.map((t) => TopicSchema.parse(t));
export const SEED_DEPENDENCIES: DependencyEdge[] = RAW_EDGES.map((e) => DependencyEdgeSchema.parse(e));

export function getTopicBySlug(slug: string): Topic | undefined {
  return SEED_TOPICS.find((t) => t.slug === slug);
}

export function getTopicById(id: string): Topic | undefined {
  return SEED_TOPICS.find((t) => t.id === id);
}
