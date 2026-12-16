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
  {
    id: "chem.solutions.dilution",
    slug: "dilution-molarity",
    title: "Dilution & Molarity (C1V1 = C2V2)",
    subject: "science",
    type: "procedural",
    ageRange: [13, 99],
    description:
      "Dilute 2.00 M stock from 25.0 mL to 500.0 mL and watch the concentration drop by 20× while the moles of solute stay constant.",
    labId: "chemistry-bench",
    initialLabConfig: {
      mode: "dilution",
      stockMolarity: 2,
      stockVolumeMl: 25,
      finalVolumeMl: 25,
      solutionKind: "strong-acid",
    },
    evidence: [
      "Increase final volume to 500.0 mL so the dilution factor reaches 20× and the diluted concentration is 0.100 M.",
      "Explain why adding solvent changes concentration without changing the moles of solute.",
    ],
    misconceptions: [
      "Thinking moles of solute increase when solvent is added.",
      "Multiplying concentration by the dilution factor instead of dividing by it.",
    ],
    assessmentPrompt:
      "Dilute 2.00 M stock from 25.0 mL to 500.0 mL and verify the new concentration is near 0.100 M (dilution factor at least 19).",
    assessmentCondition: "mode_is:dilution&&molarity_near:0.100,0.003&&dilution_factor_gte:19",
    sampleQuestion: "Why does diluting 25 mL to 500 mL drop the concentration by a factor of 20?",
    quickChecks: [
      {
        id: "dilute_to_500",
        prompt: "Set the final volume V2 to 500.0 mL.",
        expectedCondition: "dilution_factor_gte:19",
        hint: "V2/V1 = 500.0/25.0 = 20.",
      },
      {
        id: "diluted_molarity",
        prompt: "Reach a diluted concentration near 0.100 M.",
        expectedCondition: "molarity_near:0.100,0.003",
        hint: "C2 = C1 × V1 / V2 = 2.00 × 25.0 / 500.0.",
      },
    ],
    predictionCheck: {
      question:
        "You dilute 25.0 mL of 2.00 M stock to a total volume of 500.0 mL. What is the new concentration?",
      options: ["0.100 M", "0.200 M", "2.00 M", "40.0 M"],
      correctIndex: 0,
      explanation:
        "Moles stay constant (50.0 mmol), so C2 = 50.0 mmol / 500.0 mL = 0.100 M; volume increases 20× so concentration drops 20×.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "Which statement best explains why C2 = C1V1 / V2 during ideal dilution?",
      options: [
        "The number of moles of solute is conserved while total volume changes.",
        "Adding solvent increases the number of solute particles proportionally.",
        "The molar mass of the solute decreases as volume increases.",
        "Dilution raises the temperature so molecules move faster.",
      ],
      correctIndex: 0,
      explanation:
        "Only solvent is added, so moles n = C1V1 = C2V2 remain constant while V2 changes.",
    },
  },
  {
    id: "chem.acids.strong_ph",
    slug: "strong-acid-ph",
    title: "Strong Acid pH & the Logarithmic Scale",
    subject: "science",
    type: "conceptual",
    ageRange: [13, 99],
    description:
      "Use the ideal strong-acid pH bench to see how a tenfold dilution shifts pH by one unit on the logarithmic scale.",
    labId: "chemistry-bench",
    initialLabConfig: {
      mode: "ph",
      solutionKind: "strong-acid",
      phMolarity: 0.1,
    },
    evidence: [
      "Set the strong acid concentration to 0.010 M and verify pH is near 2.00.",
      "Explain why a tenfold decrease in [H+] raises pH by exactly 1.00 unit.",
    ],
    misconceptions: [
      "Thinking strong acids always have pH 0 or 1 regardless of concentration.",
      "Confusing the logarithmic pH scale with a linear concentration scale.",
    ],
    assessmentPrompt:
      "Choose the strong-acid bench with concentration 0.010 M and check that pH is near 2.00.",
    assessmentCondition: "mode_is:ph&&solution_kind_is:strong-acid&&ph_near:2.00,0.05",
    sampleQuestion: "Why is the pH of 0.010 M strong acid equal to 2.00 rather than 1.00?",
    quickChecks: [
      {
        id: "choose_acid_kind",
        prompt: "Choose strong acid as the solution kind.",
        expectedCondition: "solution_kind_is:strong-acid",
        hint: "Use the Solution kind toggle in pH mode.",
      },
      {
        id: "set_0010_m",
        prompt: "Set the concentration to 0.010 M and check pH ≈ 2.00.",
        expectedCondition: "ph_near:2.00,0.05",
        hint: "pH = −log10(0.010) = 2.00.",
      },
    ],
    predictionCheck: {
      question: "A 0.010 M strong monoprotic acid solution at 25 °C has a pH closest to:",
      options: ["1.00", "2.00", "7.00", "12.00"],
      correctIndex: 1,
      explanation:
        "A strong acid fully dissociates, so [H+] = 0.010 M and pH = −log10(0.010) = 2.00.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question:
        "For a strong monoprotic acid at 25 °C, how does changing concentration from 0.10 M to 0.010 M change pH?",
      options: [
        "pH increases by 1, from 1.00 to 2.00.",
        "pH decreases by 1, from 2.00 to 1.00.",
        "pH stays the same because strong acids fully dissociate.",
        "pH increases by 10, from 1.00 to 11.00.",
      ],
      correctIndex: 0,
      explanation:
        "A tenfold dilution lowers [H+] by a factor of 10, so pH increases by log10(10) = 1.",
    },
  },
  {
    id: "chem.acids.titration",
    slug: "strong-base-titration",
    title: "Strong Acid–Strong Base Titration Curve",
    subject: "science",
    type: "procedural",
    ageRange: [14, 99],
    description:
      "Titrate 25.0 mL of 0.100 M strong acid with 0.100 M strong base and find the exact equivalence point at 25.00 mL on the pH curve.",
    labId: "chemistry-bench",
    initialLabConfig: {
      mode: "titration",
      analyteMolarity: 0.1,
      analyteVolumeMl: 25,
      titrantMolarity: 0.1,
      titrantVolumeMl: 0,
    },
    evidence: [
      "Add base with 0.01 mL precision until the equivalence point at 25.00 mL, where pH is 7.00.",
      "Explain why the pH changes slowly far from equivalence and steeply near equivalence.",
    ],
    misconceptions: [
      "Thinking the equivalence point means equal volumes rather than equal moles.",
      "Believing pH stays neutral the whole time because both reactants are strong.",
    ],
    assessmentPrompt:
      "Add strong base to the 25.0 mL 0.100 M acid analyte until equivalence is reached and pH is near 7.00.",
    assessmentCondition: "mode_is:titration&&equivalence_reached&&ph_near:7.00,0.20",
    sampleQuestion: "Why does the titration curve jump steeply around 25.00 mL?",
    quickChecks: [
      {
        id: "half_equivalent",
        prompt: "Add base to about 12.5 mL and observe the still-acidic pH near 1.48.",
        expectedCondition: "mode_is:titration&&ph_lte:2",
        hint: "At 12.5 mL the acid is only half-neutralized; excess H+ remains.",
      },
      {
        id: "reach_equivalence",
        prompt: "Find the equivalence volume where pH is 7.00.",
        expectedCondition: "equivalence_reached&&ph_near:7.00,0.20",
        hint: "Veq = Ca·Va / Cb = (0.100 × 25.0) / 0.100 = 25.00 mL; use the numeric input for 0.01 mL precision.",
      },
    ],
    predictionCheck: {
      question:
        "25.00 mL of 0.100 M strong acid is titrated with 0.100 M strong base. What is the pH at the equivalence point (25 °C)?",
      options: ["pH 1.00", "pH 7.00", "pH 9.30", "pH 12.36"],
      correctIndex: 1,
      explanation:
        "Equal moles of strong acid and strong base neutralize completely to water and spectator ions; the ideal pH is 7.00.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question:
        "Near 25.00 mL in this strong acid–strong base titration, why does pH change so steeply after adding only 0.02 mL more base?",
      options: [
        "The excess H+ or OH− switches sign, and near neutral the tiny leftover concentration divided by total volume makes pH very sensitive.",
        "The base suddenly turns into a weak acid at 25 mL.",
        "The total solution volume drops sharply at equivalence.",
        "The base stops dissociating once 25 mL has been added.",
      ],
      correctIndex: 0,
      explanation:
        "At equivalence the leftover acid/base is near zero; adding a tiny excess leaves a small concentration (around 2×10^-5 M) whose negative log gives pH about 4.7 or 9.3.",
    },
  },
  {
    id: "phys.optics.thin_lens",
    slug: "thin-lens-image-formation",
    title: "Thin Lens Image Formation",
    subject: "science",
    type: "procedural",
    ageRange: [13, 99],
    description:
      "Move the object and screen around a convex lens to test 1/f = 1/do + 1/di, magnification, and where a real image focuses.",
    labId: "ray-optics",
    initialLabConfig: {
      lensType: "convex",
      focalLengthCm: 10,
      objectDistanceCm: 30,
      objectHeightCm: 4,
      screenDistanceCm: 15,
      raysVisible: true,
    },
    evidence: [
      "Move the object to 20 cm from the 10 cm convex lens and observe the real image at 20 cm with magnification −1.",
      "Place the screen at the image distance (within ±0.5 cm) so the real image is in focus.",
    ],
    misconceptions: [
      "Thinking the image always forms at the focal point.",
      "Assuming a real image is always upright or larger than the object.",
    ],
    assessmentPrompt:
      "With a convex lens of focal length 10 cm, move the object to 20 cm and focus the screen at the real image (di ≈ 20 cm, m ≈ −1).",
    assessmentCondition:
      "lens_type_is:convex&&image_distance_near:20,1&&magnification_near:-1,0.1&&image_real_is:true&&screen_focused",
    sampleQuestion: "Why does moving the object closer to a convex lens move the real image farther away?",
    quickChecks: [
      {
        id: "object_at_20",
        prompt: "Move the object to 20.0 cm from the convex lens.",
        expectedCondition: "object_distance_near:20,0.5",
        hint: "Set object distance dₒ to 20.0 cm.",
      },
      {
        id: "focus_screen",
        prompt: "Place the screen where the projected real image is in focus.",
        expectedCondition: "screen_focused",
        hint: "A real image is in focus when the screen sits at dᵢ = 20 cm.",
      },
    ],
    predictionCheck: {
      question:
        "An object sits 30.0 cm from a convex lens with focal length 10.0 cm. Where does the real image form?",
      options: [
        "15.0 cm on the opposite side of the lens",
        "20.0 cm on the opposite side of the lens",
        "10.0 cm on the same side as the object",
        "At infinity",
      ],
      correctIndex: 0,
      explanation:
        "1/f = 1/do + 1/di gives 1/10 = 1/30 + 1/di, so di = 15.0 cm; the image is real and inverted with m = −0.5.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question:
        "What happens if the object distance equals the focal length of a convex lens (do = f)?",
      options: [
        "Outgoing rays are parallel and no finite image forms on the screen.",
        "The image forms at the focal point on the opposite side.",
        "The image is virtual, upright, and magnified.",
        "The lens stops refracting light.",
      ],
      correctIndex: 0,
      explanation:
        "When do = f, 1/do = 1/f, so 1/di = 0 and di is infinite; the refracted rays are parallel.",
    },
  },
  {
    id: "phys.optics.magnifier",
    slug: "magnifying-glass-virtual-image",
    title: "Magnifying Glass & Virtual Images",
    subject: "science",
    type: "conceptual",
    ageRange: [13, 99],
    description:
      "Place an object inside the focal point of a convex lens and see why the magnifying-glass image is virtual, upright, and magnified.",
    labId: "ray-optics",
    initialLabConfig: {
      lensType: "convex",
      focalLengthCm: 10,
      objectDistanceCm: 20,
      objectHeightCm: 4,
      screenDistanceCm: 20,
      raysVisible: true,
    },
    evidence: [
      "Move the object to 5.0 cm (inside the 10 cm focal length) and observe di = −10 cm with m = +2.",
      "Explain why a virtual image cannot be focused on a screen.",
    ],
    misconceptions: [
      "Thinking virtual images are always inverted and smaller than the object.",
      "Assuming a magnified image must be real and projectable.",
    ],
    assessmentPrompt:
      "With a convex lens of focal length 10 cm, move the object to 5.0 cm so the image is virtual at −10 cm with magnification +2.",
    assessmentCondition:
      "lens_type_is:convex&&object_distance_near:5,0.2&&image_distance_near:-10,1&&magnification_near:2,0.1&&image_real_is:false",
    sampleQuestion: "Why can't the virtual image from a magnifying glass be projected onto a screen?",
    quickChecks: [
      {
        id: "inside_focal",
        prompt: "Move the object inside the focal point to 5.0 cm.",
        expectedCondition: "object_distance_near:5,0.2",
        hint: "Set dₒ = 5.0 cm, which is less than f = 10 cm.",
      },
      {
        id: "check_virtual",
        prompt: "Verify the image is virtual and magnified (m ≈ +2).",
        expectedCondition: "image_real_is:false&&magnification_near:2,0.1",
        hint: "At do = 5 cm, di = −10 cm and m = −di/do = +2.",
      },
    ],
    predictionCheck: {
      question: "A convex lens with f = 10 cm has an object at do = 5 cm. Which image forms?",
      options: [
        "Real, inverted, and reduced",
        "Virtual, upright, and magnified (2×)",
        "Real, inverted, and magnified",
        "Virtual, inverted, and reduced",
      ],
      correctIndex: 1,
      explanation:
        "di = (do·f)/(do − f) = (5·10)/(5 − 10) = −10 cm, and m = −di/do = +2; the negative di means a virtual, upright, magnified image.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "Which pair of statements about real and virtual images from thin lenses is correct?",
      options: [
        "Real images can be projected on a screen and are inverted for a single convex lens; virtual images are upright and cannot be projected.",
        "Both real and virtual images can be projected on a screen.",
        "Virtual images are always inverted and smaller than the object.",
        "Real images are always virtual in a convex lens.",
      ],
      correctIndex: 0,
      explanation:
        "Real images form where outgoing rays actually meet (di > 0), can be projected, and are inverted; virtual images form from backward ray extensions (di < 0) and are upright.",
    },
  },
  {
    id: "math.prob.bayes_rare",
    slug: "bayes-rare-disease",
    title: "Base Rates & Bayes' Theorem",
    subject: "math",
    type: "conceptual",
    ageRange: [14, 99],
    description:
      "See why a 99% sensitive test can still leave a positive result with only about a 17% chance of disease when prevalence is 1%.",
    labId: "probability-bayes",
    initialLabConfig: {
      mode: "bayes",
      prior: 0.1,
      sensitivity: 0.9,
      falsePositive: 0.2,
      samples: 0,
      seed: 42,
    },
    evidence: [
      "Set prior 1%, sensitivity 99%, and false-positive rate 5% in Bayes mode.",
      "Verify the posterior P(condition | positive) is near 0.167 (1/6).",
    ],
    misconceptions: [
      "Confusing sensitivity P(+|D) with the posterior P(D|+).",
      "Ignoring the base rate (prior) when interpreting a positive test.",
    ],
    assessmentPrompt:
      "Set the rare-disease values: prior 1%, sensitivity 99%, false-positive rate 5%, and check that the posterior is near 0.167.",
    assessmentCondition: "mode_is:bayes&&posterior_near:0.167,0.01",
    sampleQuestion: "Why don't most positive test results mean the patient has the disease when prevalence is 1%?",
    quickChecks: [
      {
        id: "rare_prior",
        prompt: "Set the prior probability of the condition to 0.010 (1%).",
        expectedCondition: "prior_near:0.01,0.005",
        hint: "Use the rare disease preset or type 0.010 into the prior input.",
      },
      {
        id: "posterior_rare",
        prompt: "With prior 1%, sensitivity 99%, and false-positive rate 5%, check the posterior is near 0.167.",
        expectedCondition: "mode_is:bayes&&posterior_near:0.167,0.01",
        hint: "P(D|+) ≈ 1/6 ≈ 0.1667; most positive tests come from the 99% of people without the condition.",
      },
    ],
    predictionCheck: {
      question:
        "A rare disease affects 1% of people. A test has 99% sensitivity and a 5% false-positive rate. If a person tests positive, what is the approximate probability they have the disease?",
      options: ["About 17%", "About 50%", "About 95%", "About 99%"],
      correctIndex: 0,
      explanation:
        "True-positive mass = 0.01 × 0.99 = 0.0099; false-positive mass = 0.99 × 0.05 = 0.0495; P(+) = 0.0594; posterior = 0.0099/0.0594 ≈ 1/6 ≈ 0.167.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question:
        "Why is the posterior probability after a positive test much lower than the test's 99% sensitivity in the rare-disease case?",
      options: [
        "Because the condition is rare, many more healthy people exist, so even 5% false positives outnumber true positives.",
        "Because sensitivity and false-positive rate are always equal.",
        "Because the prior probability is larger than the sensitivity.",
        "Because a positive test proves the condition is impossible.",
      ],
      correctIndex: 0,
      explanation:
        "Posterior depends on both sensitivity and base rate; here the healthy group is 99 times larger, producing 49.5 false positives per 1,000 versus 9.9 true positives.",
    },
  },
  {
    id: "math.prob.simulation_convergence",
    slug: "bayes-simulation-convergence",
    title: "Seeded Simulation & Convergence",
    subject: "math",
    type: "procedural",
    ageRange: [14, 99],
    description:
      "Run deterministic seeded trials of the rare-disease test and watch observed frequencies converge toward the theoretical 5.94% positive rate.",
    labId: "probability-bayes",
    initialLabConfig: {
      mode: "simulation",
      prior: 0.01,
      sensitivity: 0.99,
      falsePositive: 0.05,
      samples: 0,
      seed: 42,
    },
    evidence: [
      "Run at least 500 seeded trials with seed 42 and observe a positive rate near 0.059.",
      "Compare observed and theoretical positive rates and posteriors as trial count grows.",
    ],
    misconceptions: [
      "Expecting small samples to match theoretical probabilities exactly.",
      "Thinking a new random seed should produce identical results for the same sample count.",
    ],
    assessmentPrompt:
      "In simulation mode with seed 42, run at least 500 trials and check that the observed positive rate is near 0.059 (5.9%).",
    assessmentCondition:
      "mode_is:simulation&&samples_gte:500&&observed_positive_rate_near:0.059,0.015",
    sampleQuestion: "Why do small simulated samples sometimes differ a lot from the theoretical 5.94% positive rate?",
    quickChecks: [
      {
        id: "at_least_500",
        prompt: "Run at least 500 simulated people with seed 42.",
        expectedCondition: "mode_is:simulation&&samples_gte:500",
        hint: "Press the Seed 42 · 500 trials preset or raise the trial count.",
      },
      {
        id: "observed_rate",
        prompt: "Check that the observed positive rate is near 0.059 (5.9%).",
        expectedCondition: "observed_positive_rate_near:0.059,0.015",
        hint: "With enough trials, the observed frequency approaches the theoretical 5.94%.",
      },
    ],
    predictionCheck: {
      question:
        "With prior 1%, sensitivity 99%, false-positive rate 5%, and 500 or more seeded trials, what observed positive rate should the simulation approach?",
      options: ["About 5.9%", "About 1.0%", "About 50%", "About 99%"],
      correctIndex: 0,
      explanation:
        "P(+) = 0.99×0.01 + 0.05×0.99 = 0.0099 + 0.0495 = 0.0594, about 5.9%.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question:
        "Why does the simulated posterior get closer to the theoretical posterior as the number of seeded trials increases?",
      options: [
        "The law of large numbers makes observed frequencies converge toward the probabilities encoded by the model.",
        "Each trial's probability changes after every run.",
        "The seed forces every trial to match the expected value exactly.",
        "Increasing samples increases the prior probability.",
      ],
      correctIndex: 0,
      explanation:
        "Independent random trials vary less around their expected proportions as n grows, so frequency estimates converge to the theoretical probabilities.",
    },
  },
  {
    id: "elec.dc.ohm_law",
    slug: "ohm-law-series-circuit",
    title: "Ohm's Law in Series Circuits",
    subject: "science",
    type: "procedural",
    ageRange: [12, 99],
    description:
      "Compare parallel and series resistor circuits with a 9 V source, then switch to series to see how equivalent resistance lowers the current.",
    labId: "electronics-circuit",
    initialLabConfig: {
      mode: "dc",
      voltage: 9,
      r1: 10,
      r2: 20,
      r3: 30,
      topology: "parallel",
      switchClosed: true,
    },
    evidence: [
      "Switch the circuit from parallel to series.",
      "Verify the closed-circuit current is near 0.30 A through the series equivalent resistance of 30 Ω.",
    ],
    misconceptions: [
      "Thinking adding resistors in series decreases total resistance.",
      "Using the parallel formula for a series circuit.",
    ],
    assessmentPrompt:
      "Switch the circuit to series topology and check that current is near 0.30 A with the switch closed.",
    assessmentCondition: "topology_is:series&&current_near:0.3,0.02&&switch_closed",
    sampleQuestion: "Why is the current smaller in series than in parallel for the same resistors?",
    quickChecks: [
      {
        id: "switch_series",
        prompt: "Change the circuit topology from parallel to series.",
        expectedCondition: "topology_is:series",
        hint: "Select the Series topology button.",
      },
      {
        id: "current_03",
        prompt: "With V = 9 V and a closed series circuit, check the current is near 0.30 A.",
        expectedCondition: "current_near:0.3,0.02",
        hint: "In this solver series R = R1 + R2 = 10 + 20 = 30 Ω, so I = 9/30 = 0.30 A.",
      },
    ],
    predictionCheck: {
      question:
        "A 9 V battery drives a closed series circuit with R1 = 10 Ω and R2 = 20 Ω. What is the current?",
      options: ["0.30 A", "0.90 A", "1.35 A", "3.00 A"],
      correctIndex: 0,
      explanation: "Series equivalent resistance is R1 + R2 = 30 Ω, so I = V/R = 9/30 = 0.30 A.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "What happens when a second resistor is added in series with an existing resistor at the same voltage?",
      options: [
        "Equivalent resistance increases, so current decreases.",
        "Equivalent resistance decreases, so current increases.",
        "Current stays exactly the same because voltage is fixed.",
        "Current becomes zero whenever a second resistor is added.",
      ],
      correctIndex: 0,
      explanation:
        "Series resistances add: Req = R1 + R2 + …, so a larger Req gives a smaller current I = V/Req for the same voltage.",
    },
  },
  {
    id: "stats.normal.empirical_tail",
    slug: "normal-z-score-tail",
    title: "Normal Tails & the 95% Rule",
    subject: "math",
    type: "conceptual",
    ageRange: [13, 99],
    description:
      "Move the z-score on a standard normal curve to 1.96 and watch the right-tail probability drop to about 0.025.",
    labId: "stats-data",
    initialLabConfig: {
      mode: "normal",
      mu: 0,
      sigma: 1,
      z: 0,
    },
    evidence: [
      "Set z near 1.96 on a standard normal curve (mu = 0, sigma = 1).",
      "Verify the right-tail probability is at most 0.05.",
    ],
    misconceptions: [
      "Thinking 1.96 marks a 5% one-sided tail rather than a 2.5% tail.",
      "Believing the central 95% interval leaves 95% in the tails.",
    ],
    assessmentPrompt:
      "Set z near 1.96 on the standard normal distribution and confirm the right-tail probability is at most 0.05.",
    assessmentCondition: "z_near:1.96,0.05&&right_tail_lte:0.05",
    sampleQuestion: "Why is the critical z value for a two-sided 95% interval 1.96?",
    quickChecks: [
      {
        id: "z_196",
        prompt: "Move z to 1.96 on the standard normal curve.",
        expectedCondition: "z_near:1.96,0.05",
        hint: "Drag the z slider near 1.96 or type 1.96 into the numeric input.",
      },
      {
        id: "tail_under_5",
        prompt: "Check that the right-tail probability is at most 0.05.",
        expectedCondition: "right_tail_lte:0.05",
        hint: "At z = 1.96, about 2.5% of the distribution lies to the right.",
      },
    ],
    predictionCheck: {
      question: "For a standard normal distribution (mu = 0, sigma = 1), what is the right-tail probability P(Z > 1.96)?",
      options: ["About 0.025 (2.5%)", "About 0.05 (5%)", "About 0.16 (16%)", "About 0.50 (50%)"],
      correctIndex: 0,
      explanation:
        "The central 95% interval is |Z| ≤ 1.96, leaving 2.5% in each tail.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question:
        "A z-score of 1.96 lies at the boundary of the central 95% of a normal distribution. What does that mean about the two tails together?",
      options: [
        "Each tail has probability about 2.5%, for a combined 5% outside the central interval.",
        "Both tails together have probability 95%.",
        "The left tail is 95% and the right tail is 5%.",
        "The distribution is no longer symmetric.",
      ],
      correctIndex: 0,
      explanation:
        "The normal curve is symmetric, so the remaining 5% splits evenly: 2.5% below −1.96 and 2.5% above +1.96.",
    },
  },
  {
    id: "music.intervals.perfect_fifth",
    slug: "perfect-fifth-ear-training",
    title: "Perfect Fifth: Seven Semitones",
    subject: "general",
    type: "procedural",
    ageRange: [10, 99],
    description:
      "Select C4 in the ear-training lab, then play a perfect fifth seven semitones above it to connect interval size with sound.",
    labId: "music-theory",
    initialLabConfig: {
      selectedNote: "C4",
      selectedKey: "C",
    },
    evidence: [
      "Select C4 as the root note and play the interval of 7 semitones.",
      "Verify the interval is a perfect fifth and that notes were sent to audio playback.",
    ],
    misconceptions: [
      "Counting five semitones instead of seven for a perfect fifth.",
      "Confusing a perfect fifth with an octave (12 semitones).",
    ],
    assessmentPrompt:
      "With C4 selected, play a perfect fifth (7 semitones) so the interval condition and note playback are satisfied.",
    assessmentCondition: "interval_semitones:7&&has_notes",
    sampleQuestion: "Why is a perfect fifth seven semitones wide?",
    quickChecks: [
      {
        id: "select_c4",
        prompt: "Select note C4 as the interval root.",
        expectedCondition: "note_is:C4",
        hint: "Click C4 on the piano keyboard.",
      },
      {
        id: "play_fifth",
        prompt: "Play a perfect fifth (7 semitones) above the selected note.",
        expectedCondition: "interval_semitones:7&&has_notes",
        hint: "Choose the Perfect 5th interval (7 semitones) and play it.",
      },
    ],
    predictionCheck: {
      question: "How many semitones wide is a perfect fifth?",
      options: ["5 semitones", "7 semitones", "8 semitones", "12 semitones"],
      correctIndex: 1,
      explanation: "A perfect fifth spans 7 semitones, for example C up to G.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "Which interval name matches 7 semitones?",
      options: ["Perfect fifth", "Perfect fourth", "Major sixth", "Octave"],
      correctIndex: 0,
      explanation:
        "A perfect fourth is 5 semitones, a perfect fifth is 7 semitones, a major sixth is 9, and an octave is 12.",
    },
  },
  {
    id: "econ.markets.supply_demand",
    slug: "supply-demand-equilibrium",
    title: "Supply, Demand & Equilibrium Shifts",
    subject: "general",
    type: "conceptual",
    ageRange: [13, 99],
    description:
      "Shift the demand curve in the market simulator and see equilibrium price and quantity move along the stationary supply curve.",
    labId: "economics-sim",
    initialLabConfig: {
      mode: "supply-demand",
      demandShift: 0,
      supplyShift: 0,
    },
    evidence: [
      "Increase demand shift to at least +10 while supply shift stays at 0.",
      "Verify equilibrium price reaches at least 24.",
    ],
    misconceptions: [
      "Shifting a demand curve right while assuming price stays fixed.",
      "Confusing a shift of the demand curve with a movement along it.",
    ],
    assessmentPrompt:
      "In supply-and-demand mode, shift demand right by at least 10 units (supply unchanged) until price is at least 24.",
    assessmentCondition: "mode_is:supply-demand&&demand_shift_gte:10&&price_gte:24",
    sampleQuestion: "Why does a rightward demand shift raise both equilibrium price and quantity?",
    quickChecks: [
      {
        id: "shift_demand",
        prompt: "Shift demand right by at least 10 units.",
        expectedCondition: "demand_shift_gte:10",
        hint: "Raise the demand shift slider to +10 or more.",
      },
      {
        id: "price_24",
        prompt: "With no supply shift, bring equilibrium price to at least 24.",
        expectedCondition: "price_gte:24",
        hint: "Price = (120 + demandShift − 10)/5; demandShift = +10 gives price 24.",
      },
    ],
    predictionCheck: {
      question:
        "In this simulator, equilibrium price is P = (120 + demandShift − (10 + supplyShift)) / 5. If demand shifts right by +10 and supply is unchanged, what happens to price?",
      options: [
        "Price rises from 22 to 24.",
        "Price falls from 22 to 20.",
        "Price stays at 22.",
        "Price rises from 10 to 20.",
      ],
      correctIndex: 0,
      explanation:
        "Initially P = (120 − 10)/5 = 22. With demandShift = +10, P = (130 − 10)/5 = 24.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question:
        "What happens to equilibrium price and quantity when demand increases (shifts right) while supply is unchanged?",
      options: [
        "Both equilibrium price and quantity increase.",
        "Price increases but quantity decreases.",
        "Price decreases and quantity increases.",
        "Both price and quantity decrease.",
      ],
      correctIndex: 0,
      explanation:
        "At every price buyers want more; the new intersection with the upward-sloping supply curve lies at both higher price and higher quantity.",
    },
  },
  {
    id: "math.linalg.shear",
    slug: "matrix-shear-transform",
    title: "Matrices as Motions: Shear Transform",
    subject: "math",
    type: "representational",
    ageRange: [15, 99],
    description:
      "Build the shear matrix that fixes (1,0) and lifts (0,1) to (1,1), keeping the unit square's area equal to 1.",
    labId: "linear-algebra",
    initialLabConfig: {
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
    evidence: [
      "In Transform mode, edit M so its first column is (1,0) and its second column is (1,1).",
      "Verify determinant 1 and unit-square area scale 1 while e2' moves to (1,1).",
    ],
    misconceptions: [
      "Putting the image of (0,1) in the first column instead of the second column.",
      "Thinking a shear must change the area of the unit square.",
    ],
    assessmentPrompt:
      "Edit matrix M in Transform mode so the shear fixes (1,0), sends (0,1) to (1,1), and keeps determinant 1.",
    assessmentCondition:
      "mode_is:transform&&m00_near:1,0.05&&m01_near:1,0.05&&m10_near:0,0.05&&m11_near:1,0.05&&determinant_near:1,0.05",
    sampleQuestion:
      "Why does the shear matrix [[1,1],[0,1]] keep area unchanged even though it tilts the unit square?",
    quickChecks: [
      {
        id: "shear_m01",
        prompt: "Set m01 to 1 while keeping m00=1, m10=0, m11=1.",
        expectedCondition: "m01_near:1,0.05",
        hint: "The second column is the image of (0,1); its x-coordinate is m01.",
      },
      {
        id: "shear_determinant",
        prompt: "Confirm the shear preserves signed area with determinant 1.",
        expectedCondition: "determinant_near:1,0.05",
        hint: "det(M) = m00·m11 − m01·m10 = 1·1 − 1·0 = 1.",
      },
    ],
    predictionCheck: {
      question:
        "The shear matrix M = [[1,1],[0,1]] moves the unit square into a parallelogram. What is the area of the transformed square?",
      options: ["1 (area unchanged)", "0 (collapsed)", "2", "0.5"],
      correctIndex: 0,
      explanation:
        "det(M) = 1·1 − 1·0 = 1, so the area scale is |det| = 1; shearing tilts the square without changing its area.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "What do the columns of a 2×2 matrix tell you geometrically?",
      options: [
        "The images of the basis vectors (1,0) and (0,1) under the transformation.",
        "The coordinates of the eigenvectors only.",
        "The area and perimeter of the unit square.",
        "The rotation angle and trace of the matrix.",
      ],
      correctIndex: 0,
      explanation:
        "A linear map is determined by where it sends the basis vectors: column 1 is M·(1,0) and column 2 is M·(0,1).",
    },
  },
  {
    id: "math.linalg.eigenvalues",
    slug: "real-eigenvalues-stretch",
    title: "Eigenvectors & Real Eigenvalues",
    subject: "math",
    type: "conceptual",
    ageRange: [15, 99],
    description:
      "Compare a 90° rotation with no real eigenvectors to a diagonal stretch whose eigenvalues and eigenvector directions are real.",
    labId: "linear-algebra",
    initialLabConfig: {
      mode: "transform",
      m00: 0,
      m01: -1,
      m10: 1,
      m11: 0,
      n00: 0,
      n01: -1,
      n10: 1,
      n11: 0,
      order: "MN",
    },
    evidence: [
      "Observe that M = [[0,-1],[1,0]] rotates the plane and has no real eigenvalue directions.",
      "Set M = [[2,0],[0,0.5]] to reveal real eigenvalues 2 and 0.5 with trace 2.5 and determinant 1.",
    ],
    misconceptions: [
      "Assuming every 2×2 real matrix has real eigenvalues.",
      "Thinking eigenvalues are the diagonal entries even for non-diagonal matrices.",
    ],
    assessmentPrompt:
      "In Transform mode, set a diagonal stretch with trace 2.5 and determinant 1 (for example [[2,0],[0,0.5]]) so the eigenvalues are real.",
    assessmentCondition:
      "mode_is:transform&&trace_near:2.5,0.05&&determinant_near:1,0.05&&eigenvalue_real",
    sampleQuestion: "Why does a 90° rotation have no real eigenvectors while a diagonal stretch does?",
    quickChecks: [
      {
        id: "eigen_diagonal",
        prompt: "Set m00 near 2 and m11 near 0.5 (a diagonal stretch).",
        expectedCondition: "m00_near:2,0.05&&m11_near:0.5,0.05",
        hint: "Change the diagonal entries m00 and m11 of M.",
      },
      {
        id: "eigen_real_target",
        prompt: "Reach trace 2.5, determinant 1, and real eigenvalues.",
        expectedCondition:
          "trace_near:2.5,0.05&&determinant_near:1,0.05&&eigenvalue_real",
        hint: "Try M = [[2,0],[0,0.5]]; its discriminant is 2.5² − 4·1 = 2.25 > 0.",
      },
    ],
    predictionCheck: {
      question:
        "For the 90° rotation matrix M = [[0,-1],[1,0]], what are its eigenvalues?",
      options: [
        "±i (complex, not real)",
        "1 and 0",
        "2 and 0.5",
        "−1 and −1",
      ],
      correctIndex: 0,
      explanation:
        "trace = 0 and det = 1, so the characteristic equation is λ² + 1 = 0 with roots ±i.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "When does a 2×2 real matrix have two real eigenvalues (counting a repeated root)?",
      options: [
        "When its discriminant trace² − 4·det is greater than or equal to 0.",
        "Only when the matrix is diagonal.",
        "Only when its determinant is negative.",
        "Whenever the trace is zero.",
      ],
      correctIndex: 0,
      explanation:
        "The eigenvalues solve λ² − trace·λ + det = 0, so they are real exactly when the discriminant trace² − 4·det ≥ 0.",
    },
  },
  {
    id: "bio.genetics.punnett_monohybrid",
    slug: "punnett-monohybrid-cross",
    title: "Monohybrid Punnett Square (Aa × Aa)",
    subject: "science",
    type: "procedural",
    ageRange: [12, 99],
    description:
      "Cross two heterozygous parents Aa × Aa, read the 3:1 dominant-to-recessive phenotype ratio, and find the 2/3 carrier probability among unaffected siblings.",
    labId: "genetics",
    initialLabConfig: {
      mode: "punnett",
      parent1: "AA",
      parent2: "AA",
      inheritanceMode: "autosomal_recessive",
      offspringCount: 100,
      seed: 42,
    },
    evidence: [
      "Set both parent genotypes to Aa and confirm the Punnett square has four equally likely outcomes: AA, Aa, Aa, aa.",
      "Verify the dominant-to-recessive phenotype ratio near 3:1 and the carrier probability near 0.667 among unaffected offspring.",
    ],
    misconceptions: [
      "Thinking each offspring has a 50% chance of being affected from two carrier parents (it is 1/4).",
      "Listing the carrier probability among unaffected siblings as 1/2 instead of 2/3.",
    ],
    assessmentPrompt:
      "In Punnett mode, cross Aa × Aa under autosomal recessive inheritance and verify the 3:1 phenotype ratio and 2/3 carrier probability among unaffected siblings.",
    assessmentCondition:
      "mode_is:punnett&&parent1_is:Aa&&parent2_is:Aa&&punnett_complete&&phenotype_ratio_near:3,0.1&&carrier_probability_near:0.667,0.01",
    sampleQuestion:
      "If two carrier parents (Aa × Aa) have an unaffected child, why is the chance that child is a carrier 2/3?",
    quickChecks: [
      {
        id: "parents_both_heterozygous",
        prompt: "Set both Parent 1 and Parent 2 genotypes to Aa.",
        expectedCondition: "mode_is:punnett&&parent1_is:Aa&&parent2_is:Aa",
        hint: "Choose Aa in both parent genotype controls.",
      },
      {
        id: "phenotype_ratio_3",
        prompt: "Confirm the dominant-to-recessive phenotype ratio is near 3:1.",
        expectedCondition: "punnett_complete&&phenotype_ratio_near:3,0.1",
        hint: "Count dominant phenotypes (AA and Aa) versus recessive (aa) among the four cells: 3 versus 1.",
      },
      {
        id: "carrier_probability_two_thirds",
        prompt: "Check the carrier probability among unaffected siblings is near 0.667.",
        expectedCondition: "carrier_probability_near:0.667,0.01",
        hint: "Among the three unaffected outcomes (AA, Aa, Aa), two are carriers: 2/3.",
      },
    ],
    predictionCheck: {
      question:
        "In a complete-dominance monohybrid cross Aa × Aa, what fraction of offspring are expected to show the dominant phenotype?",
      options: ["3/4", "1/4", "1/2", "All offspring (4/4)"],
      correctIndex: 0,
      explanation:
        "The four equally likely genotypes are AA, Aa, Aa, aa; three of the four show the dominant phenotype, giving 3:1.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question:
        "An unaffected sibling comes from an Aa × Aa autosomal recessive cross. What is the probability that this sibling is a carrier (Aa)?",
      options: [
        "2/3, because only AA, Aa, and Aa remain possible among unaffected offspring.",
        "1/4, because only one of the four Punnett cells is Aa.",
        "1/2, because each parent has one dominant and one recessive allele.",
        "1, because every unaffected child must be a carrier.",
      ],
      correctIndex: 0,
      explanation:
        "Conditioning on being unaffected eliminates aa, leaving AA, Aa, Aa; two of those three equally likely outcomes are carriers, so 2/3 ≈ 0.667.",
    },
  },
  {
    id: "bio.genetics.pedigree_recessive",
    slug: "autosomal-recessive-pedigree",
    title: "Reading a Pedigree: Autosomal Recessive Inheritance",
    subject: "science",
    type: "conceptual",
    ageRange: [13, 99],
    description:
      "Use a family tree where two unaffected parents have an affected child to identify autosomal recessive inheritance and explain why autosomal dominant does not fit.",
    labId: "genetics",
    initialLabConfig: {
      mode: "pedigree",
      parent1: "Aa",
      parent2: "Aa",
      inheritanceMode: "autosomal_dominant",
      offspringCount: 100,
      seed: 42,
    },
    evidence: [
      "Observe that unaffected parents I-1 and I-2 have an affected daughter II-1.",
      "Select the inheritance hypothesis that allows two unaffected carrier parents to have an affected child.",
    ],
    misconceptions: [
      "Thinking unaffected parents cannot have an affected child under any Mendelian pattern.",
      "Forgetting that autosomal dominant traits require an affected parent for an affected child (under complete dominance).",
    ],
    assessmentPrompt:
      "In Pedigree mode, identify the inheritance pattern that explains two unaffected parents having an affected child.",
    assessmentCondition: "mode_is:pedigree&&inheritance_mode_is:autosomal_recessive",
    sampleQuestion:
      "Why does an affected child born to two unaffected parents point to autosomal recessive inheritance?",
    quickChecks: [
      {
        id: "pedigree_mode_selected",
        prompt: "Switch the lab to Pedigree identification mode.",
        expectedCondition: "mode_is:pedigree",
        hint: "Use the Lab mode control and choose Pedigree identification.",
      },
      {
        id: "pedigree_recessive_hypothesis",
        prompt: "Select the inheritance hypothesis consistent with unaffected parents and an affected child.",
        expectedCondition: "mode_is:pedigree&&inheritance_mode_is:autosomal_recessive",
        hint: "Recessive carriers can be unaffected yet pass the recessive allele to an affected child.",
      },
    ],
    predictionCheck: {
      question:
        "Two unaffected parents have an affected child. Which inheritance pattern best explains this observation?",
      options: [
        "Autosomal recessive",
        "Autosomal dominant",
        "A trait that must appear in every generation",
        "A trait caused only by the father's Y chromosome",
      ],
      correctIndex: 0,
      explanation:
        "Two heterozygous carrier parents (Aa × Aa) are unaffected but can each pass a recessive allele, producing an affected aa child with probability 1/4.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question:
        "Why does an affected child born to two unaffected parents rule out autosomal dominant inheritance under complete dominance?",
      options: [
        "An affected child would need a dominant allele from at least one affected parent, but both parents are unaffected (aa).",
        "Autosomal dominant traits can never appear in females.",
        "Dominant traits always skip a generation.",
        "Unaffected parents cannot carry any alleles for a dominant trait.",
      ],
      correctIndex: 0,
      explanation:
        "Under complete dominance, affected individuals have at least one dominant allele and an affected parent; two unaffected aa parents can only pass recessive alleles, so dominant inheritance is inconsistent with the pedigree.",
    },
  },
  {
    id: "py.lists.copy_method",
    slug: "python-list-copy-method",
    title: "List.copy(): A Fresh Outer List",
    subject: "python",
    type: "procedural",
    ageRange: [11, 99],
    description:
      "Call .copy() on a list, append to the copy, and see that the original and the copy live at distinct heap addresses.",
    labId: "python-trace",
    initialLabConfig: {
      code: "a = [4, 5]\nb = a.copy()\nb.append(6)\nprint(a, b)",
    },
    evidence: [
      "Run b = a.copy(), then b.append(6) so a stays [4, 5] while b becomes [4, 5, 6].",
      "Confirm a and b point to distinct heap objects and both print correctly.",
    ],
    misconceptions: [
      "Thinking .copy() creates an alias like b = a does.",
      "Expecting appending to b to change a as well.",
    ],
    assessmentPrompt:
      "Run the trace so b = a.copy() is followed by b.append(6); confirm a is still [4, 5], b is [4, 5, 6], and they have distinct heap IDs.",
    assessmentCondition:
      "distinct_heap:a,b&&var_equals:a=[4,5]&&var_equals:b=[4,5,6]&&stdout_contains:[4, 5] [4, 5, 6]",
    sampleQuestion: "How is b = a.copy() different from b = a?",
    quickChecks: [
      {
        id: "copy_distinct_heap",
        prompt: "Run b = a.copy() so a and b point to different heap objects.",
        expectedCondition: "distinct_heap:a,b",
        hint: "Replace b = a with b = a.copy().",
      },
      {
        id: "copy_append_isolated",
        prompt: "Append 6 to b and confirm a is [4, 5] while b is [4, 5, 6].",
        expectedCondition: "var_equals:a=[4,5]&&var_equals:b=[4,5,6]",
        hint: "Add the line b.append(6) before print(a, b).",
      },
    ],
    predictionCheck: {
      question:
        "After a = [4, 5]; b = a.copy(); b.append(6), what are a and b?",
      options: [
        "a = [4, 5] and b = [4, 5, 6]",
        "a = [4, 5, 6] and b = [4, 5, 6]",
        "a = [4, 5] and b = [4, 5]",
        "a = [6] and b = [4, 5, 6]",
      ],
      correctIndex: 0,
      explanation:
        ".copy() returns a new list containing the same elements, so appending to b leaves a unchanged.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "What does list.copy() return?",
      options: [
        "A new list object with the same elements as the original.",
        "The exact same list object (an alias).",
        "A reversed version of the list.",
        "A tuple containing the list's elements.",
      ],
      correctIndex: 0,
      explanation:
        "copy() creates a new outer list with the same element references, so mutating the copy does not affect the original.",
    },
  },
  {
    id: "py.loops.range_sum",
    slug: "python-range-accumulator",
    title: "Looping with range(): Sum Accumulator",
    subject: "python",
    type: "procedural",
    ageRange: [11, 99],
    description:
      "Use range(1, 5) to add 1 + 2 + 3 + 4 into total and observe the accumulator reach 10.",
    labId: "python-trace",
    initialLabConfig: {
      code: "total = 0\nfor n in [1, 2, 3, 4]:\n    total = total + n\nprint(total)",
    },
    evidence: [
      "Rewrite the loop to iterate over range(1, 5) and add each n to total.",
      "Confirm total ends at 10 and the program prints 10.",
    ],
    misconceptions: [
      "Thinking range(1, 5) includes 5.",
      "Forgetting to initialize the accumulator before the loop.",
    ],
    assessmentPrompt:
      "Use a for loop over range(1, 5) to accumulate total; verify total equals 10 and 10 is printed.",
    assessmentCondition: "var_equals:total=10&&stdout_contains:10",
    sampleQuestion: "Why does range(1, 5) loop exactly four times?",
    quickChecks: [
      {
        id: "range_total_10",
        prompt: "Make total reach 10 by summing 1 through 4.",
        expectedCondition: "var_equals:total=10",
        hint: "Use range(1, 5), which yields 1, 2, 3, and 4.",
      },
      {
        id: "range_print_10",
        prompt: "Print the final total so stdout shows 10.",
        expectedCondition: "stdout_contains:10",
        hint: "Keep print(total) as the last statement.",
      },
    ],
    predictionCheck: {
      question: "What does this code print?\ntotal = 0\nfor n in range(1, 5):\n    total = total + n\nprint(total)",
      options: ["10", "15", "4", "5"],
      correctIndex: 0,
      explanation:
        "range(1, 5) yields 1, 2, 3, 4; their sum is 1 + 2 + 3 + 4 = 10.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "Which values does range(1, 5) produce in a Python for loop?",
      options: [
        "1, 2, 3, 4",
        "1, 2, 3, 4, 5",
        "0, 1, 2, 3, 4",
        "5 only",
      ],
      correctIndex: 0,
      explanation:
        "range(start, stop) starts at start and stops before stop, so range(1, 5) produces 1, 2, 3, 4.",
    },
  },
  {
    id: "py.functions.call_frame",
    slug: "python-function-call-frame",
    title: "Function Calls & the Call Stack",
    subject: "python",
    type: "representational",
    ageRange: [12, 99],
    description:
      "Step into a call to double(5) and watch the call stack grow as x is bound inside the function frame before the return value flows back.",
    labId: "python-trace",
    initialLabConfig: {
      code: "def double(x):\n    return x * 2\n\nresult = double(5)\nprint(result)",
    },
    evidence: [
      "Step through result = double(5) until the call stack includes both <module> and double.",
      "Verify that inside the frame the parameter x is bound to 5.",
    ],
    misconceptions: [
      "Thinking x is a global variable that persists after the call.",
      "Believing the function body executes on the def line rather than when called.",
    ],
    assessmentPrompt:
      "Step through double(5) and pause while a frame for double is active with parameter x equal to 5.",
    assessmentCondition: "frame_depth_gte:2&&var_equals:x=5",
    sampleQuestion: "Why does x hold 5 only while double is executing?",
    quickChecks: [
      {
        id: "call_frame_depth",
        prompt: "Step into double(5) so the call stack has at least two frames.",
        expectedCondition: "frame_depth_gte:2",
        hint: "Advance the trace until the line result = double(5) calls the function.",
      },
      {
        id: "call_frame_x_5",
        prompt: "Confirm the parameter x is bound to 5 inside the call.",
        expectedCondition: "var_equals:x=5",
        hint: "The argument 5 is bound to parameter x when double is called.",
      },
    ],
    predictionCheck: {
      question: "In the code def double(x): return x * 2, then result = double(5), what is result?",
      options: ["10", "5", "25", "7"],
      correctIndex: 0,
      explanation:
        "Calling double(5) binds parameter x to 5 inside the function's frame and returns 5 * 2 = 10.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "What happens when double(5) is called in Python?",
      options: [
        "A new frame is pushed with parameter x bound to 5; when it returns, the frame is discarded and 10 is assigned to result.",
        "The def line runs again and rebinds the global name x.",
        "Python executes the function body only once, at the moment it is defined.",
        "The value 5 is passed by reference and permanently stored in the global scope.",
      ],
      correctIndex: 0,
      explanation:
        "Each call creates a frame binding parameters to arguments; return sends the result back and the frame is destroyed.",
    },
  },
  {
    id: "math.calc.riemann_sum",
    slug: "riemann-approximates-integral",
    title: "Riemann Sums Converge to the Integral",
    subject: "math",
    type: "procedural",
    ageRange: [16, 99],
    description:
      "Under the curve y = x² over [0, 2], increase the number of right-endpoint rectangles and watch the Riemann error fall below 0.5.",
    labId: "visual-math",
    initialLabConfig: {
      mode: "calculus",
      curveA: 1,
      rectangles: 4,
      pointX: 1,
      slices: 8,
      radius: 3,
    },
    evidence: [
      "In calculus mode with y = x² on [0, 2], raise the rectangle count to 32.",
      "Verify the Riemann error relative to the exact integral 8/3 is at most 0.5.",
    ],
    misconceptions: [
      "Thinking a single large rectangle is close enough to the integral.",
      "Believing the error grows as the number of rectangles increases.",
    ],
    assessmentPrompt:
      "In calculus mode with y = x² over [0, 2], use at least 24 right-endpoint rectangles and confirm the integral error is at most 0.5.",
    assessmentCondition:
      "mode_is:calculus&&rectangles_gte:24&&integral_error_lte:0.5",
    sampleQuestion: "Why do more Riemann rectangles make the estimate more accurate?",
    quickChecks: [
      {
        id: "calc_mode_24",
        prompt: "Switch to Calculus mode and raise the rectangle count to 24 or more.",
        expectedCondition: "mode_is:calculus&&rectangles_gte:24",
        hint: "Drag the rectangle slider to 24+ with curve a = 1.",
      },
      {
        id: "calc_error_small",
        prompt: "Confirm the Riemann error is at most 0.5 against the exact integral 8/3.",
        expectedCondition: "integral_error_lte:0.5",
        hint: "The right-endpoint sum overestimates; more rectangles shrink the gap.",
      },
    ],
    predictionCheck: {
      question:
        "For y = x² on [0, 2], the exact area is 8/3 ≈ 2.667. What happens to the right-endpoint Riemann sum as the rectangle count grows?",
      options: [
        "It approaches 2.667 from above.",
        "It approaches 2.667 from below.",
        "It stays constant at 4 regardless of rectangle count.",
        "It grows without bound.",
      ],
      correctIndex: 0,
      explanation:
        "x² is increasing on [0, 2], so right endpoints overestimate; as Δx → 0 the sum converges to ∫₀² x² dx = 8/3.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "Why does increasing the number of rectangles improve a Riemann sum estimate?",
      options: [
        "With more, narrower rectangles, the endpoint value represents the function better over each subinterval, so the total error shrinks.",
        "More rectangles make the function's exact integral larger.",
        "The sum telescopes and ignores the curve.",
        "Rectangle count does not matter once there are at least two.",
      ],
      correctIndex: 0,
      explanation:
        "The error is bounded by the variation of f over each subinterval times Δx; as Δx→0, those strips shrink to zero.",
    },
  },
  {
    id: "math.calc.tangent_slope",
    slug: "tangent-slope-derivative",
    title: "Tangent Slope at a Point",
    subject: "math",
    type: "conceptual",
    ageRange: [16, 99],
    description:
      "Set y = 2x², move the point to x = 1, and read the tangent slope 2ax = 4 as the derivative at that point.",
    labId: "visual-math",
    initialLabConfig: {
      mode: "calculus",
      curveA: 1.5,
      pointX: 0.5,
      rectangles: 8,
      slices: 8,
      radius: 3,
    },
    evidence: [
      "Change the curve to y = 2x² (curveA = 2) and place the point near x = 1.",
      "Verify the tangent slope is at least 3, matching 2·2·1 = 4.",
    ],
    misconceptions: [
      "Confusing the y-value 2x² with the slope 2ax.",
      "Thinking the derivative is the same at every point of a parabola.",
    ],
    assessmentPrompt:
      "In calculus mode, set curve a to at least 1 (for example 2), move the point near x = 1, and confirm the tangent slope is at least 3.",
    assessmentCondition:
      "mode_is:calculus&&point_near:1,0.1&&tangent_slope_gte:3&&curve_a_gte:1",
    sampleQuestion: "Why does the tangent slope of y = ax² equal 2ax at the point x?",
    quickChecks: [
      {
        id: "tangent_point_one",
        prompt: "Move the point to x ≈ 1 in calculus mode.",
        expectedCondition: "mode_is:calculus&&point_near:1,0.1",
        hint: "Drag the point slider toward 1.",
      },
      {
        id: "tangent_slope_at_least_3",
        prompt: "Raise curve a so the tangent slope at x ≈ 1 is at least 3.",
        expectedCondition: "tangent_slope_gte:3",
        hint: "Slope = 2·a·x; with a = 2 and x = 1 the slope is 4.",
      },
    ],
    predictionCheck: {
      question: "For y = 2x², what is the slope of the tangent line at x = 1?",
      options: ["4", "2", "8", "1"],
      correctIndex: 0,
      explanation:
        "The derivative of ax² is 2ax, so at a = 2 and x = 1 the slope is 2·2·1 = 4.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "What does the derivative of y = ax² at x tell you geometrically?",
      options: [
        "The slope of the tangent line to the curve at that point.",
        "The y-coordinate of the curve at that point.",
        "The area under the curve up to that point.",
        "The value of x where the curve crosses the x-axis.",
      ],
      correctIndex: 0,
      explanation:
        "The derivative measures the instantaneous rate of change, which equals the tangent line's slope at the point.",
    },
  },
  {
    id: "math.circle.radius_scaling",
    slug: "circle-radius-area-scaling",
    title: "Area Scales with the Square of Radius",
    subject: "math",
    type: "conceptual",
    ageRange: [11, 99],
    description:
      "Grow the circle radius from 1.5 to 4 with 24+ slices and compare the approximated area with πr².",
    labId: "visual-math",
    initialLabConfig: {
      mode: "circle-slice",
      radius: 1.5,
      slices: 12,
    },
    evidence: [
      "In circle-slice mode, set radius to at least 4 and slices to at least 24.",
      "Verify the slice approximation tightens around πr² = 16π ≈ 50.27.",
    ],
    misconceptions: [
      "Thinking doubling the radius only doubles the area.",
      "Believing the slice approximation is an exact polygon area for small slice counts.",
    ],
    assessmentPrompt:
      "In circle-slice mode, set the radius to at least 4 and slices to at least 24.",
    assessmentCondition: "mode_is:circle-slice&&radius_gte:4&&slices_gte:24",
    sampleQuestion: "Why does doubling a circle's radius quadruple its area?",
    quickChecks: [
      {
        id: "circle_radius_4",
        prompt: "Set the circle radius to at least 4.",
        expectedCondition: "mode_is:circle-slice&&radius_gte:4",
        hint: "Drag the radius slider to 4 or higher.",
      },
      {
        id: "circle_slices_24",
        prompt: "Increase the number of slices to at least 24 so the polygon approximates the circle closely.",
        expectedCondition: "slices_gte:24",
        hint: "Drag the slice slider to 24 or more.",
      },
    ],
    predictionCheck: {
      question: "A circle's radius doubles from 2 cm to 4 cm. What happens to its area?",
      options: [
        "It becomes 4 times as large.",
        "It becomes 2 times as large.",
        "It stays the same.",
        "It becomes 8 times as large.",
      ],
      correctIndex: 0,
      explanation: "Area = πr² scales with r²; multiplying r by 2 multiplies area by 2² = 4.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "Why does a circle's area scale with the square of its radius?",
      options: [
        "Area fills a two-dimensional region whose size depends on two length directions, each scaling with r.",
        "Because circumference scales linearly with r.",
        "Because π is the square of the diameter.",
        "Because the number of slices grows with the radius.",
      ],
      correctIndex: 0,
      explanation:
        "Any 2D shape scaled by a factor k has its area multiplied by k²; for a circle that yields π(kr)² = k²·πr².",
    },
  },
  {
    id: "sci.phys.elastic_collision",
    slug: "elastic-collision-conservation",
    title: "Elastic Collisions: Energy and Momentum Conserved",
    subject: "science",
    type: "procedural",
    ageRange: [14, 99],
    description:
      "Set restitution to 1 in the collision bench and observe that both momentum and kinetic energy are conserved for m1 = 2 kg, u1 = 4 m/s and m2 = 3 kg, u2 = −1 m/s.",
    labId: "physics-motion",
    initialLabConfig: {
      mode: "collisions",
      m1: 2,
      m2: 3,
      u1: 4,
      u2: -1,
      restitution: 0.5,
      collisionDim: "1d",
    },
    evidence: [
      "Switch the physics lab to Collisions mode and set restitution e = 1.",
      "Verify the collision is elastic and that kinetic energy and momentum are conserved within tolerance.",
    ],
    misconceptions: [
      "Thinking kinetic energy is always conserved in collisions.",
      "Believing momentum can disappear when the collision is inelastic.",
    ],
    assessmentPrompt:
      "In Collisions mode with m1 = 2 kg, m2 = 3 kg, u1 = 4 m/s, u2 = −1 m/s, set restitution to 1 and confirm an elastic collision with conserved energy and momentum.",
    assessmentCondition:
      "mode_is:collisions&&elastic_collision&&kinetic_energy_conserved&&momentum_conserved",
    sampleQuestion: "What distinguishes an elastic collision from an inelastic one?",
    quickChecks: [
      {
        id: "collision_mode_elastic",
        prompt: "Open Collisions mode and set restitution to 1.",
        expectedCondition: "mode_is:collisions&&elastic_collision",
        hint: "Set restitution e to 1.0 (perfectly elastic).",
      },
      {
        id: "collision_conserved",
        prompt: "Confirm kinetic energy is conserved (loss ≤ 0.01 J).",
        expectedCondition: "kinetic_energy_conserved&&momentum_conserved",
        hint: "With e = 1 the solver keeps ½mv² total unchanged.",
      },
    ],
    predictionCheck: {
      question:
        "For a perfectly elastic 1D collision with m1 = 2 kg, u1 = 4 m/s and m2 = 3 kg, u2 = −1 m/s, what is the final velocity of m1?",
      options: ["−2 m/s", "4.0 m/s", "0.0 m/s", "1.8 m/s"],
      correctIndex: 0,
      explanation:
        "v1 = ((m1 − m2)u1 + 2m2u2)/(m1 + m2) = ((2 − 3)(4) + 2(3)(−1))/5 = (−4 − 6)/5 = −2 m/s.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "In a perfectly elastic collision, which quantities are conserved?",
      options: [
        "Both momentum and kinetic energy.",
        "Momentum only; kinetic energy is always lost.",
        "Kinetic energy only; momentum can change.",
        "Neither; both depend on restitution.",
      ],
      correctIndex: 0,
      explanation:
        "An elastic collision (e = 1) has no kinetic-energy loss, and momentum is conserved in every isolated collision.",
    },
  },
  {
    id: "sci.phys.inelastic_collision",
    slug: "perfectly-inelastic-collision",
    title: "Perfectly Inelastic Collisions: Maximum Kinetic Loss",
    subject: "science",
    type: "procedural",
    ageRange: [14, 99],
    description:
      "Set restitution to 0 so a 2 kg body moving at 6 m/s sticks to a stationary 3 kg body; momentum still balances while kinetic energy drops.",
    labId: "physics-motion",
    initialLabConfig: {
      mode: "collisions",
      m1: 2,
      m2: 3,
      u1: 6,
      u2: 0,
      restitution: 1,
      collisionDim: "1d",
    },
    evidence: [
      "In Collisions mode with u1 = 6 m/s, u2 = 0, set restitution e = 0.",
      "Verify the collision is inelastic, momentum is conserved, and at least 10 J of kinetic energy is lost.",
    ],
    misconceptions: [
      "Thinking the bodies stick together only if their masses are equal.",
      "Believing momentum is lost when kinetic energy is lost.",
    ],
    assessmentPrompt:
      "In Collisions mode with m1 = 2 kg, m2 = 3 kg, u1 = 6 m/s, u2 = 0, set restitution 0 and confirm an inelastic collision losing at least 10 J while conserving momentum.",
    assessmentCondition:
      "mode_is:collisions&&inelastic_collision&&kinetic_loss_gte:10&&momentum_conserved",
    sampleQuestion: "Where does the lost kinetic energy go in a perfectly inelastic collision?",
    quickChecks: [
      {
        id: "inelastic_e_zero",
        prompt: "Set restitution to 0 in Collisions mode.",
        expectedCondition: "inelastic_collision",
        hint: "Lower the restitution e slider to 0.",
      },
      {
        id: "inelastic_loss",
        prompt: "Confirm at least 10 J of kinetic energy is lost while momentum stays conserved.",
        expectedCondition: "kinetic_loss_gte:10&&momentum_conserved",
        hint: "Before: ½·2·36 = 36 J; after sticking, ½·5·(2.4)² = 14.4 J; 21.6 J is lost.",
      },
    ],
    predictionCheck: {
      question:
        "A 2 kg cart at 6 m/s hits a stationary 3 kg cart and they stick together. What is their common velocity?",
      options: ["2.4 m/s", "6.0 m/s", "3.0 m/s", "0 m/s"],
      correctIndex: 0,
      explanation:
        "Momentum conservation: 2·6 + 3·0 = 5·v → v = 12/5 = 2.4 m/s.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "In a perfectly inelastic collision, which statement is true?",
      options: [
        "Momentum is conserved, but kinetic energy is lost as deformation, heat, or sound.",
        "Both momentum and kinetic energy are conserved.",
        "Kinetic energy is conserved, but momentum is lost.",
        "The final velocity is always zero.",
      ],
      correctIndex: 0,
      explanation:
        "Momentum conservation holds in isolated collisions; a perfectly inelastic (e = 0) collision maximizes kinetic-energy loss.",
    },
  },
  {
    id: "sci.phys.oblique_collision_2d",
    slug: "oblique-2d-collision",
    title: "Oblique 2D Collisions: Normal & Tangential Components",
    subject: "science",
    type: "conceptual",
    ageRange: [15, 99],
    description:
      "Switch the collision bench to 2D, rotate the collision normal to 30°, and see that the normal impulse changes both velocity components while momentum stays conserved.",
    labId: "physics-motion",
    initialLabConfig: {
      mode: "collisions",
      m1: 2,
      m2: 4,
      u1: 5,
      u2: 0,
      restitution: 1,
      collisionDim: "1d",
      collisionAngleDeg: 0,
    },
    evidence: [
      "In Collisions mode, switch the collision dimension to 2D and set the collision angle near 30°.",
      "Verify total mass ≥ 6 kg, momentum conserved, and the second body leaves with speed at least 0.5 m/s.",
    ],
    misconceptions: [
      "Thinking a 2D collision needs a different momentum law than 1D.",
      "Assuming the tangential velocity component changes during the impulse.",
    ],
    assessmentPrompt:
      "In Collisions mode, choose the 2D collision dimension and keep total mass ≥ 6 kg so momentum is conserved and body 2's final speed is at least 0.5 m/s.",
    assessmentCondition:
      "mode_is:collisions&&collision_dim_is:2d&&mass_total_gte:6&&momentum_conserved&&final_speed2_gte:0.5",
    sampleQuestion: "Why does momentum conservation still hold as a vector equation in a 2D collision?",
    quickChecks: [
      {
        id: "oblique_dim_2d",
        prompt: "Switch the collision dimension from 1D to 2D.",
        expectedCondition: "collision_dim_is:2d",
        hint: "Select the 2D oblique collision option.",
      },
      {
        id: "oblique_momentum",
        prompt: "Confirm momentum is conserved and body 2 leaves with speed at least 0.5 m/s.",
        expectedCondition: "momentum_conserved&&final_speed2_gte:0.5",
        hint: "With m1 = 2 kg, m2 = 4 kg, u1 = 5 m/s, u2 = 0, body 2 is struck and moves after the impulse.",
      },
    ],
    predictionCheck: {
      question:
        "In an elastic 2D collision, which component of each body's velocity can change during the impulse?",
      options: [
        "The normal component, while the tangential component is unchanged.",
        "Only the tangential component, while the normal component is unchanged.",
        "Neither component changes.",
        "Both components always become zero.",
      ],
      correctIndex: 0,
      explanation:
        "If the contact surfaces are frictionless, the impulse acts only along the collision normal; tangential velocity is untouched.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "How is total momentum conserved in an oblique 2D collision?",
      options: [
        "Vectorially: both the x- and y-components of total momentum are conserved separately.",
        "Only the total speed is conserved.",
        "Only the x-component is conserved; the y-component may vanish.",
        "Momentum is not conserved once the collision is oblique.",
      ],
      correctIndex: 0,
      explanation:
        "Treating momentum as a vector, Σp_x and Σp_y before equal Σp_x and Σp_y after the collision.",
    },
  },
  {
    id: "elec.dc.parallel_current",
    slug: "parallel-resistors-current",
    title: "Parallel Resistors Lower Equivalent Resistance",
    subject: "science",
    type: "procedural",
    ageRange: [13, 99],
    description:
      "Compare 20 Ω in series against 20 Ω ∥ 30 Ω on a 12 V source and watch equivalent resistance drop below 12.5 Ω while current rises above 0.95 A.",
    labId: "electronics-circuit",
    initialLabConfig: {
      mode: "dc",
      voltage: 12,
      r1: 20,
      r2: 30,
      r3: 30,
      topology: "series",
      switchClosed: true,
    },
    evidence: [
      "With V = 12 V, R1 = 20 Ω, R2 = 30 Ω, switch topology from series to parallel.",
      "Verify equivalent resistance ≤ 12.5 Ω, current ≥ 0.95 A, and the LED stays on.",
    ],
    misconceptions: [
      "Thinking adding a parallel branch increases total resistance.",
      "Believing the current through parallel branches is the same as through the series path.",
    ],
    assessmentPrompt:
      "Switch the 12 V, R1 = 20 Ω, R2 = 30 Ω circuit from series to parallel and verify equivalent resistance ≤ 12.5 Ω, current ≥ 0.95 A, and the LED is on.",
    assessmentCondition:
      "mode_is:dc&&topology_is:parallel&&resistance_lte:12.5&&current_gte:0.95&&led_on",
    sampleQuestion: "Why does adding a parallel resistor increase the total current drawn from the battery?",
    quickChecks: [
      {
        id: "parallel_topology",
        prompt: "Switch the circuit topology from series to parallel.",
        expectedCondition: "mode_is:dc&&topology_is:parallel",
        hint: "Select Parallel in the topology control.",
      },
      {
        id: "parallel_current_high",
        prompt: "Confirm equivalent resistance ≤ 12.5 Ω and current ≥ 0.95 A with the LED on.",
        expectedCondition: "resistance_lte:12.5&&current_gte:0.95&&led_on",
        hint: "20 ∥ 30 = 600/50 = 12 Ω; I = 12/12 = 1.0 A.",
      },
    ],
    predictionCheck: {
      question:
        "A 12 V source is connected to a 20 Ω resistor in parallel with a 30 Ω resistor. What is the equivalent resistance?",
      options: ["12 Ω", "50 Ω", "10 Ω", "600 Ω"],
      correctIndex: 0,
      explanation:
        "1/Req = 1/20 + 1/30 = 5/60 = 1/12, so Req = 12 Ω.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "Compared with the same resistors in series, placing them in parallel at the same voltage gives:",
      options: [
        "A smaller equivalent resistance and a larger total current.",
        "A larger equivalent resistance and a smaller total current.",
        "The same equivalent resistance.",
        "Zero current through all branches.",
      ],
      correctIndex: 0,
      explanation:
        "Parallel paths provide additional routes for current; their conductances add, so Req is less than the smallest branch resistance.",
    },
  },
  {
    id: "elec.dc.closed_switch",
    slug: "closed-switch-completes-circuit",
    title: "A Closed Switch Completes the Circuit",
    subject: "science",
    type: "procedural",
    ageRange: [11, 99],
    description:
      "Open the switch and watch current and the LED go dead, then close it again with R1 = 10 Ω and R2 = 20 Ω on 9 V.",
    labId: "electronics-circuit",
    initialLabConfig: {
      mode: "dc",
      voltage: 9,
      r1: 10,
      r2: 20,
      r3: 30,
      topology: "series",
      switchClosed: false,
    },
    evidence: [
      "Close the switch in the series circuit with V = 9 V and R1 + R2 = 30 Ω.",
      "Verify current is at least 0.2 A and the LED is on.",
    ],
    misconceptions: [
      "Thinking a series circuit still carries current when the switch is open.",
      "Believing the LED stays on in an open circuit because voltage is still present.",
    ],
    assessmentPrompt:
      "Close the switch in DC mode with V = 9 V and R1 + R2 = 30 Ω; confirm the switch is closed, the LED is on, and current ≥ 0.2 A.",
    assessmentCondition: "mode_is:dc&&switch_closed&&led_on&&current_gte:0.2",
    sampleQuestion: "Why does opening a switch stop current everywhere in a series loop?",
    quickChecks: [
      {
        id: "switch_close",
        prompt: "Close the switch in the series circuit.",
        expectedCondition: "mode_is:dc&&switch_closed",
        hint: "Press the switch toggle to close the circuit.",
      },
      {
        id: "switch_led_on",
        prompt: "Confirm the LED turns on and current is at least 0.2 A.",
        expectedCondition: "led_on&&current_gte:0.2",
        hint: "With 9 V across 30 Ω, I = 9/30 = 0.30 A.",
      },
    ],
    predictionCheck: {
      question:
        "A 9 V series circuit has R1 = 10 Ω and R2 = 20 Ω with a closed switch. What is the current through R2?",
      options: ["0.30 A", "0.90 A", "0.45 A", "0 A"],
      correctIndex: 0,
      explanation:
        "Series current is the same everywhere: I = V/(R1 + R2) = 9/30 = 0.30 A.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "Why does opening the switch stop the LED in a single-loop series circuit?",
      options: [
        "An open switch breaks the conducting path, so no complete path exists for charge to flow.",
        "The battery voltage drops to zero as soon as the switch opens.",
        "The LED becomes a short circuit.",
        "Resistors stop having resistance in an open circuit.",
      ],
      correctIndex: 0,
      explanation:
        "Current requires a closed conducting loop; the open switch introduces essentially infinite resistance in series.",
    },
  },
  {
    id: "elec.logic.half_adder",
    slug: "logic-half-adder-carry",
    title: "Half Adder: Sum and Carry from XOR and AND",
    subject: "science",
    type: "representational",
    ageRange: [13, 99],
    description:
      "Configure the logic bench as a half adder, switch both inputs to 1, and see sum = 0 with carry = 1 as 1 + 1 becomes binary 10.",
    labId: "electronics-circuit",
    initialLabConfig: {
      mode: "logic",
      gate: "HALF_ADDER",
      inputA: false,
      inputB: false,
    },
    evidence: [
      "Switch the electronics lab to Logic mode with the HALF_ADDER gate.",
      "Set both inputs to 1 and verify sum = 0 while carry = 1.",
    ],
    misconceptions: [
      "Expecting sum = 1 when both inputs are 1 (that ignores the carry).",
      "Confusing the half adder's carry output with its sum output.",
    ],
    assessmentPrompt:
      "In Logic mode with the half adder gate, set input A = 1 and input B = 1 and confirm sum = 0 and carry = 1.",
    assessmentCondition:
      "mode_is:logic&&gate_is:HALF_ADDER&&input_a_is:1&&input_b_is:1&&sum_is:0&&carry_is:1",
    sampleQuestion: "Why is 1 + 1 equal to sum 0 with carry 1 in binary addition?",
    quickChecks: [
      {
        id: "half_adder_gate",
        prompt: "Switch the lab to Logic mode and select the HALF_ADDER gate.",
        expectedCondition: "mode_is:logic&&gate_is:HALF_ADDER",
        hint: "Choose Logic mode, then the Half Adder gate.",
      },
      {
        id: "half_adder_both_one",
        prompt: "Set both inputs to 1 and confirm sum = 0 and carry = 1.",
        expectedCondition: "input_a_is:1&&input_b_is:1&&sum_is:0&&carry_is:1",
        hint: "The half adder uses XOR for sum (1⊕1 = 0) and AND for carry (1·1 = 1).",
      },
    ],
    predictionCheck: {
      question: "For a half adder with inputs A = 1 and B = 1, what are sum and carry?",
      options: ["sum = 0, carry = 1", "sum = 1, carry = 1", "sum = 0, carry = 0", "sum = 1, carry = 0"],
      correctIndex: 0,
      explanation:
        "Sum = A XOR B = 0 and carry = A AND B = 1, representing binary 10 (decimal 2).",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "Which logic gates form a half adder?",
      options: [
        "XOR computes the sum; AND computes the carry.",
        "OR computes the sum; XOR computes the carry.",
        "NAND computes the sum; OR computes the carry.",
        "Only a single AND gate is needed for both outputs.",
      ],
      correctIndex: 0,
      explanation:
        "A half adder adds two bits: sum = A ⊕ B (XOR) and carry = A·B (AND).",
    },
  },
  {
    id: "stats.normal.empirical_rule_68",
    slug: "normal-empirical-rule-68",
    title: "The 68–95–99.7 Empirical Rule",
    subject: "math",
    type: "conceptual",
    ageRange: [13, 99],
    description:
      "Move z to 1 standard deviation on a standard normal curve and verify that about 68% of values fall between −1 and +1.",
    labId: "stats-data",
    initialLabConfig: {
      mode: "normal",
      mu: 0,
      sigma: 1,
      z: 0,
    },
    evidence: [
      "In Normal mode with mu = 0 and sigma = 1, set z near 1.",
      "Verify the central area between −z and +z is at least 0.68.",
    ],
    misconceptions: [
      "Thinking 68% lies in the right tail beyond z = 1.",
      "Believing ±1σ covers 95% of the distribution.",
    ],
    assessmentPrompt:
      "In Normal mode, move z near 1 on the standard normal curve and confirm at least 0.68 of the distribution lies between −z and +z.",
    assessmentCondition: "mode_is:normal&&z_near:1,0.05&&between_gte:0.68",
    sampleQuestion: "Why does about 68% of a normal distribution lie within one standard deviation of the mean?",
    quickChecks: [
      {
        id: "z_one",
        prompt: "Move z to about 1 on the standard normal curve.",
        expectedCondition: "mode_is:normal&&z_near:1,0.05",
        hint: "Drag the z slider to 1.",
      },
      {
        id: "between_68",
        prompt: "Confirm the area between −z and +z is at least 0.68.",
        expectedCondition: "between_gte:0.68",
        hint: "The empirical rule says roughly 68% of values lie within ±1σ.",
      },
    ],
    predictionCheck: {
      question: "For a normal distribution, approximately what percentage of values lie within 1 standard deviation of the mean?",
      options: ["About 68%", "About 95%", "About 50%", "About 99.7%"],
      correctIndex: 0,
      explanation: "The empirical rule places about 68% within ±1σ, 95% within ±2σ, and 99.7% within ±3σ.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "In the 68–95–99.7 rule, what does the ±2σ interval cover?",
      options: [
        "About 95% of the distribution's values.",
        "About 68% of the distribution's values.",
        "About 50% of the distribution's values.",
        "About 99.7% of the distribution's values.",
      ],
      correctIndex: 0,
      explanation:
        "For a normal distribution, the interval mean ± 2σ captures roughly 95% of probability.",
    },
  },
  {
    id: "stats.normal.shifted_normal",
    slug: "normal-mu-sigma-z-score",
    title: "Standardizing a Shifted Normal Distribution",
    subject: "math",
    type: "conceptual",
    ageRange: [14, 99],
    description:
      "Set mu = 5 and sigma = 2, then move z to 2 (an observation 2 standard deviations above the mean) and watch the right tail fall below 5%.",
    labId: "stats-data",
    initialLabConfig: {
      mode: "normal",
      mu: 0,
      sigma: 1,
      z: 0,
    },
    evidence: [
      "In Normal mode, set mu = 5 and sigma = 2.",
      "Move z to at least 2 and verify the right-tail probability is at most 0.05.",
    ],
    misconceptions: [
      "Thinking z measures raw distance from the mean rather than distance in standard deviations.",
      "Believing changing sigma has no effect on a fixed raw score's tail probability.",
    ],
    assessmentPrompt:
      "In Normal mode, set mu near 5 and sigma near 2, move z to at least 2, and confirm the right tail is at most 0.05.",
    assessmentCondition:
      "mode_is:normal&&mu_near:5,0.25&&sigma_near:2,0.1&&z_gte:2&&right_tail_lte:0.05",
    sampleQuestion: "Why is an observation 4 units above the mean only z = 2 when σ = 2?",
    quickChecks: [
      {
        id: "shifted_mu_sigma",
        prompt: "Set mu to 5 and sigma to 2 in Normal mode.",
        expectedCondition: "mode_is:normal&&mu_near:5,0.25&&sigma_near:2,0.1",
        hint: "Use the mu and sigma controls in the normal view.",
      },
      {
        id: "shifted_z_tail",
        prompt: "Move z to at least 2 and confirm the right tail is at most 0.05.",
        expectedCondition: "z_gte:2&&right_tail_lte:0.05",
        hint: "At z = 2 only about 2.3% of normal values lie to the right.",
      },
    ],
    predictionCheck: {
      question:
        "A normal distribution has mean 5 and standard deviation 2. What is the z-score of an observation at x = 9?",
      options: ["2", "4", "1", "2.5"],
      correctIndex: 0,
      explanation: "z = (x − μ)/σ = (9 − 5)/2 = 4/2 = 2.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "What does a z-score of 2 mean for a normal distribution with mean μ and standard deviation σ?",
      options: [
        "The observation lies 2 standard deviations above the mean, and about 2.3% of values lie above it.",
        "The observation is 2 units above the mean regardless of σ.",
        "The observation lies in the bottom 2.5% of the distribution.",
        "The distribution's standard deviation is 2.",
      ],
      correctIndex: 0,
      explanation:
        "z = (x − μ)/σ measures distance in standard deviations; P(Z > 2) ≈ 0.0228 ≈ 2.3%.",
    },
  },
  {
    id: "stats.regression.least_squares",
    slug: "least-squares-regression-line",
    title: "Least-Squares Regression: Slope, Intercept, R²",
    subject: "math",
    type: "procedural",
    ageRange: [15, 99],
    description:
      "Replace a noisy scatter with points on the line y = 2x + 1 and watch the least-squares fit reach slope 2, intercept 1, and R² ≥ 0.95.",
    labId: "stats-data",
    initialLabConfig: {
      mode: "regression",
      points: [
        { x: 1, y: 8 },
        { x: 2, y: 2 },
        { x: 3, y: 9 },
        { x: 4, y: 3 },
      ],
    },
    evidence: [
      "In Regression mode, arrange points along y = 2x + 1 (for example (1,3), (2,5), (3,7), (4,9)).",
      "Verify the fitted slope is at least 1.5, intercept near 1, and R² ≥ 0.95.",
    ],
    misconceptions: [
      "Thinking R² can exceed 1.",
      "Believing a low R² means the slope is necessarily negative.",
    ],
    assessmentPrompt:
      "In Regression mode, place at least 4 points along y = 2x + 1 and verify slope ≥ 1.5, intercept near 1, and R² ≥ 0.95.",
    assessmentCondition:
      "mode_is:regression&&point_count_gte:4&&r2_gte:0.95&&slope_gte:1.5&&intercept_near:1,0.2",
    sampleQuestion: "What does R² tell you about how well a regression line fits the data?",
    quickChecks: [
      {
        id: "regression_points_line",
        prompt: "Place at least 4 points along y = 2x + 1.",
        expectedCondition: "mode_is:regression&&point_count_gte:4",
        hint: "Use the Strong positive preset or the point controls to add collinear points.",
      },
      {
        id: "regression_fit",
        prompt: "Confirm R² ≥ 0.95, slope ≥ 1.5, and intercept near 1.",
        expectedCondition: "r2_gte:0.95&&slope_gte:1.5&&intercept_near:1,0.2",
        hint: "Points exactly on a line give R² = 1 and the line's exact slope and intercept.",
      },
    ],
    predictionCheck: {
      question: "Points lie almost exactly on the line y = 2x + 1. What is the least-squares regression line's R²?",
      options: ["Close to 1", "Close to 0", "Exactly −1", "About 0.5"],
      correctIndex: 0,
      explanation: "R² measures the fraction of y-variance explained by the line; a nearly perfect fit gives R² ≈ 1.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "In a least-squares regression, what does R² = 0.95 mean?",
      options: [
        "About 95% of the variance in y is explained by the linear relationship with x.",
        "95% of the data points lie exactly on the regression line.",
        "The slope of the line is 0.95.",
        "There is a 95% chance the correlation is zero.",
      ],
      correctIndex: 0,
      explanation:
        "R² = 1 − SSE/SST is the proportion of total y-variance accounted for by the fitted line.",
    },
  },
  {
    id: "music.triads.major_triad",
    slug: "major-triad-ear-training",
    title: "Major Triad: Root, Major 3rd, Perfect 5th",
    subject: "general",
    type: "procedural",
    ageRange: [10, 99],
    description:
      "Play the C major triad so the lab shows root C and quality major while the notes C4, E4, and G4 are queued for playback.",
    labId: "music-theory",
    initialLabConfig: {
      selectedNote: "C4",
      selectedKey: "C",
    },
    evidence: [
      "Select note C4 and play the C major triad (intervals 0, 4, 7 semitones).",
      "Verify the triad root is C, the quality is major, and notes were sent to audio playback.",
    ],
    misconceptions: [
      "Thinking a major triad uses a minor third (3 semitones).",
      "Believing the fifth of a triad is 6 semitones above the root.",
    ],
    assessmentPrompt:
      "Play a major triad with root C so the lab records root C, quality major, and queues its notes for playback.",
    assessmentCondition: "triad_root_is:C&&triad_quality:major&&has_notes",
    sampleQuestion: "Why does a major triad sound bright compared with a minor triad?",
    quickChecks: [
      {
        id: "major_triad_c",
        prompt: "Play the major triad rooted at C.",
        expectedCondition: "triad_root_is:C&&triad_quality:major",
        hint: "Choose root C and the Major quality, then press Play.",
      },
      {
        id: "major_triad_audio",
        prompt: "Confirm the triad notes were queued for playback.",
        expectedCondition: "has_notes",
        hint: "The triad only counts once Play sends its notes to the audio engine.",
      },
    ],
    predictionCheck: {
      question: "How many semitones above the root are the third and fifth of a major triad?",
      options: ["4 and 7 semitones", "3 and 7 semitones", "4 and 6 semitones", "3 and 8 semitones"],
      correctIndex: 0,
      explanation: "A major triad stacks a major third (4 semitones) and a perfect fifth (7 semitones) above the root.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "What interval pattern defines a major triad?",
      options: [
        "Root, major 3rd (4 semitones), perfect 5th (7 semitones).",
        "Root, minor 3rd (3 semitones), perfect 5th (7 semitones).",
        "Root, perfect 4th (5 semitones), minor 7th (10 semitones).",
        "Root, major 2nd (2 semitones), major 6th (9 semitones).",
      ],
      correctIndex: 0,
      explanation:
        "The major triad's intervals are [0, 4, 7] semitones; the minor triad lowers the third to 3 semitones.",
    },
  },
  {
    id: "music.triads.minor_triad",
    slug: "minor-triad-ear-training",
    title: "Minor Triad: Minor 3rd, Perfect 5th",
    subject: "general",
    type: "procedural",
    ageRange: [10, 99],
    description:
      "Play the A minor triad with A4 selected and see how the minor third of 3 semitones gives the chord its darker color.",
    labId: "music-theory",
    initialLabConfig: {
      selectedNote: "A4",
      selectedKey: "C",
    },
    evidence: [
      "Select note A4 and play the A minor triad (intervals 0, 3, 7 semitones).",
      "Verify the triad root is A, the quality is minor, and notes were sent to audio playback.",
    ],
    misconceptions: [
      "Thinking a minor triad has a flat fifth (6 semitones).",
      "Believing minor and major triads differ in the fifth rather than the third.",
    ],
    assessmentPrompt:
      "Play a minor triad with root A so the lab records root A, quality minor, and queues its notes for playback.",
    assessmentCondition: "triad_root_is:A&&triad_quality:minor&&has_notes",
    sampleQuestion: "Which note of a major triad is lowered to make it minor?",
    quickChecks: [
      {
        id: "minor_triad_a",
        prompt: "Play the minor triad rooted at A.",
        expectedCondition: "triad_root_is:A&&triad_quality:minor",
        hint: "Choose root A and the Minor quality, then press Play.",
      },
      {
        id: "minor_triad_audio",
        prompt: "Confirm the triad notes were queued for playback.",
        expectedCondition: "has_notes",
        hint: "The triad counts once Play sends notes like A4, C5, E5 to the audio engine.",
      },
    ],
    predictionCheck: {
      question: "What notes make up the A minor triad?",
      options: ["A, C, E", "A, C♯, E", "A, D, E", "A, E, B"],
      correctIndex: 0,
      explanation: "A minor triad stacks a minor third (A→C, 3 semitones) and a perfect fifth (A→E, 7 semitones).",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "How does a minor triad differ from a major triad built on the same root?",
      options: [
        "Its third is lowered by one semitone (from 4 to 3 semitones above the root).",
        "Its fifth is raised by one semitone.",
        "Its root is lowered by one octave.",
        "It contains only two notes.",
      ],
      correctIndex: 0,
      explanation:
        "Major is [0, 4, 7] semitones; minor is [0, 3, 7]. Only the third changes, lowering a major third to a minor third.",
    },
  },
  {
    id: "music.progressions.i_iv_v_i",
    slug: "i-iv-v-i-progression-ear-training",
    title: "I–IV–V–I Progression in C Major",
    subject: "general",
    type: "procedural",
    ageRange: [11, 99],
    description:
      "Build and play the classic I–IV–V–I progression in C major and see 4 chords (degrees 1, 4, 5, 1) queued for playback.",
    labId: "music-theory",
    initialLabConfig: {
      selectedNote: "C4",
      selectedKey: "C",
    },
    evidence: [
      "Select key C major, build the progression with degrees 1, 4, 5, 1, and press Play.",
      "Verify the progression key is C, contains degree 5, has at least 4 chords, and notes were queued.",
    ],
    misconceptions: [
      "Thinking the V chord in C major is built on F rather than G.",
      "Believing the progression's tonic is degree 5.",
    ],
    assessmentPrompt:
      "Play the progression degrees 1, 4, 5, 1 in C major and confirm key C, degree 5 present, at least 4 chords, and notes queued.",
    assessmentCondition:
      "progression_key_is:C&&progression_contains_degree:5&&progression_length_gte:4&&has_notes",
    sampleQuestion: "Why do I, IV, and V chords feel like home, motion, and tension in C major?",
    quickChecks: [
      {
        id: "progression_degrees",
        prompt: "Add degrees 1, 4, 5, 1 in C major.",
        expectedCondition: "progression_key_is:C&&progression_contains_degree:5&&progression_length_gte:4",
        hint: "Select C major, choose the I, IV, V, I degrees, and press Play.",
      },
      {
        id: "progression_audio",
        prompt: "Confirm the progression notes were queued for playback.",
        expectedCondition: "has_notes",
        hint: "Pressing Play sends each chord's notes to the audio engine.",
      },
    ],
    predictionCheck: {
      question: "In C major, which chords are built on scale degrees I, IV, and V?",
      options: [
        "C major, F major, and G major",
        "C major, G major, and F major",
        "C major, D minor, and E minor",
        "F major, G major, and A minor",
      ],
      correctIndex: 0,
      explanation:
        "C major's scale is C D E F G A B, so degree 1 = C, degree 4 = F, degree 5 = G; each is a major triad.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "In the progression I–IV–V–I in C major, what role does the V chord (G major) typically play?",
      options: [
        "It creates tension that resolves back to the tonic I chord (C major).",
        "It is the tonic home chord.",
        "It substitutes for the IV chord with no pull.",
        "It lowers the key by a fifth permanently.",
      ],
      correctIndex: 0,
      explanation:
        "The dominant V chord contains the leading tone B that tends strongly to resolve up to C, giving the I–IV–V–I cadence its sense of return.",
    },
  },
  {
    id: "econ.markets.demand_increase",
    slug: "demand-shift-price-quantity",
    title: "Demand Shift: Price and Quantity Rise Together",
    subject: "general",
    type: "conceptual",
    ageRange: [14, 99],
    description:
      "Shift demand right by 10 units and see the equilibrium move from price 22, quantity 76 to price 24, quantity 82.",
    labId: "economics-sim",
    initialLabConfig: {
      mode: "supply-demand",
      demandShift: 0,
      supplyShift: 0,
    },
    evidence: [
      "In supply-and-demand mode, increase demand shift to 10 or more.",
      "Verify equilibrium price is at least 23 and equilibrium quantity is at least 80.",
    ],
    misconceptions: [
      "Thinking a demand increase lowers the equilibrium price.",
      "Believing quantity falls when buyers want more at every price.",
    ],
    assessmentPrompt:
      "In Supply & Demand mode, shift demand right by at least 10 units and confirm price ≥ 23 and quantity ≥ 80.",
    assessmentCondition:
      "mode_is:supply-demand&&demand_shift_gte:10&&price_gte:23&&quantity_gte:80",
    sampleQuestion: "Why does a rightward demand shift raise both price and quantity?",
    quickChecks: [
      {
        id: "demand_shift_10",
        prompt: "Increase the demand shift to 10 or more.",
        expectedCondition: "mode_is:supply-demand&&demand_shift_gte:10",
        hint: "Drag the demand shift slider right.",
      },
      {
        id: "demand_new_equilibrium",
        prompt: "Confirm the new equilibrium has price ≥ 23 and quantity ≥ 80.",
        expectedCondition: "price_gte:23&&quantity_gte:80",
        hint: "Demand rises by 10; equilibrium moves up the supply curve by 10/5 = 2 in price and 6 in quantity.",
      },
    ],
    predictionCheck: {
      question:
        "In this market, a rightward shift of demand by 10 units changes the equilibrium price from 22 to what value?",
      options: ["24", "20", "22", "26"],
      correctIndex: 0,
      explanation:
        "Equilibrium price = (a + shift − c)/(b + d) = (120 + 10 − 10)/5 = 24; the shift raises price by Δ/(b + d) = 10/5 = 2.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "When demand increases (shifts right) while supply stays fixed, what happens to equilibrium price and quantity?",
      options: [
        "Both price and quantity increase.",
        "Price falls and quantity rises.",
        "Price rises and quantity falls.",
        "Both stay unchanged.",
      ],
      correctIndex: 0,
      explanation:
        "The new demand curve intersects the unchanged supply curve higher up: the movement along supply raises both price and quantity.",
    },
  },
  {
    id: "econ.markets.supply_increase",
    slug: "supply-shift-price-down-quantity-up",
    title: "Supply Shift: Price Falls, Quantity Rises",
    subject: "general",
    type: "conceptual",
    ageRange: [14, 99],
    description:
      "Shift supply right by 10 units and watch equilibrium price fall to 20 while quantity rises to 80.",
    labId: "economics-sim",
    initialLabConfig: {
      mode: "supply-demand",
      demandShift: 0,
      supplyShift: 0,
    },
    evidence: [
      "In supply-and-demand mode, increase supply shift to 10 or more.",
      "Verify equilibrium price is at most 21 and equilibrium quantity is at least 78.",
    ],
    misconceptions: [
      "Thinking more supply raises the equilibrium price.",
      "Believing quantity decreases when supply increases.",
    ],
    assessmentPrompt:
      "In Supply & Demand mode, shift supply right by at least 10 units and confirm price ≤ 21 and quantity ≥ 78.",
    assessmentCondition:
      "mode_is:supply-demand&&supply_shift_gte:10&&price_lte:21&&quantity_gte:78",
    sampleQuestion: "Why does a rightward supply shift lower the equilibrium price?",
    quickChecks: [
      {
        id: "supply_shift_10",
        prompt: "Increase the supply shift to 10 or more.",
        expectedCondition: "mode_is:supply-demand&&supply_shift_gte:10",
        hint: "Drag the supply shift slider right.",
      },
      {
        id: "supply_new_equilibrium",
        prompt: "Confirm the new equilibrium has price ≤ 21 and quantity ≥ 78.",
        expectedCondition: "price_lte:21&&quantity_gte:78",
        hint: "Supply rises by 10; price drops by 10/5 = 2 and quantity rises by 6.",
      },
    ],
    predictionCheck: {
      question:
        "In this market, a rightward shift of supply by 10 units changes the equilibrium quantity from 76 to what value?",
      options: ["80", "72", "76", "82"],
      correctIndex: 0,
      explanation:
        "Price = (120 − (10 + 10))/5 = 20; Qd = 120 − 2(20) = 80, up from 76.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "When supply increases (shifts right) while demand stays fixed, what happens to equilibrium price and quantity?",
      options: [
        "Price falls and quantity increases.",
        "Price rises and quantity increases.",
        "Price rises and quantity falls.",
        "Both stay unchanged.",
      ],
      correctIndex: 0,
      explanation:
        "At the old price there is now a surplus; the price must fall along the demand curve until quantity supplied equals quantity demanded, which is higher than before.",
    },
  },
  {
    id: "econ.games.prisoners_dilemma",
    slug: "prisoners-dilemma-nash-equilibrium",
    title: "Prisoner's Dilemma: Defect Is Dominant",
    subject: "general",
    type: "conceptual",
    ageRange: [15, 99],
    description:
      "Load the classic Prisoner's Dilemma payoffs and solve for the unique Nash equilibrium at (Defect, Defect), where both players have a strictly dominant strategy.",
    labId: "economics-sim",
    initialLabConfig: {
      mode: "game-theory",
      rowSilentColSilent: 5,
      rowSilentColConfess: 0,
      rowConfessColSilent: 0,
      rowConfessColConfess: -1,
      colSilentColSilent: 5,
      colSilentColConfess: 0,
      colConfessColSilent: 0,
      colConfessColConfess: -1,
    },
    evidence: [
      "In game-theory mode, restore the default Prisoner's Dilemma matrix (3,−2,5,1).",
      "Verify the unique Nash cell is (1,1) and Defect is strictly dominant for both players.",
    ],
    misconceptions: [
      "Thinking (Cooperate, Cooperate) is a Nash equilibrium because it has the highest total payoff.",
      "Believing a Nash equilibrium requires both players to have dominant strategies.",
    ],
    assessmentPrompt:
      "In Game Theory mode with the default Prisoner's Dilemma payoffs, confirm the Nash cell (1,1) and that Defect is strictly dominant for both players.",
    assessmentCondition:
      "mode_is:game-theory&&nash_cell_is:1,1&&row_defect_strictly_dominant&&col_defect_strictly_dominant",
    sampleQuestion: "Why is (Defect, Defect) the unique Nash equilibrium of the Prisoner's Dilemma even though both would prefer (Cooperate, Cooperate)?",
    quickChecks: [
      {
        id: "pd_dominant",
        prompt: "Restore the symmetric payoffs so Defect is strictly dominant for both players.",
        expectedCondition: "row_defect_strictly_dominant&&col_defect_strictly_dominant",
        hint: "Reset the payoff matrix to 3, −2, 5, 1 for both players.",
      },
      {
        id: "pd_nash_cell",
        prompt: "Confirm (Defect, Defect) at row 1, column 1 is the Nash equilibrium.",
        expectedCondition: "nash_cell_is:1,1",
        hint: "At (1,1) neither player can raise their payoff by switching alone: 5 > 3 and 1 > −2.",
      },
    ],
    predictionCheck: {
      question:
        "In the classic Prisoner's Dilemma with payoffs (Cooperate, Cooperate) = (3,3), (Cooperate, Defect) = (−2,5), (Defect, Cooperate) = (5,−2), (Defect, Defect) = (1,1), what is the Nash equilibrium?",
      options: [
        "(Defect, Defect)",
        "(Cooperate, Cooperate)",
        "There are two Nash equilibria: (Cooperate, Cooperate) and (Defect, Defect).",
        "There is no Nash equilibrium.",
      ],
      correctIndex: 0,
      explanation:
        "Defect gives 5 vs 3 if the opponent cooperates and 1 vs −2 if the opponent defects, so each defects; (Defect, Defect) is the unique equilibrium.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "Why is (Defect, Defect) a Nash equilibrium in the Prisoner's Dilemma?",
      options: [
        "Given the other player defects, switching to Cooperate lowers your payoff from 1 to −2, so no player wants to deviate unilaterally.",
        "Because it gives the highest combined payoff of any cell.",
        "Because both players have no choice.",
        "Because Cooperate is strictly dominant for both players.",
      ],
      correctIndex: 0,
      explanation:
        "A profile is a Nash equilibrium if no player can gain by changing only their own action; at (Defect, Defect) each gets 1, while unilateral cooperation gives −2.",
    },
  },
  {
    id: "chem.acids.strong_base_ph",
    slug: "strong-base-ph-calculator",
    title: "Strong Base pH: From pOH to pH",
    subject: "science",
    type: "procedural",
    ageRange: [14, 99],
    description:
      "Switch the pH bench to strong base, set concentration to 0.010 M, and check that pOH = 2 implies pH = 12.",
    labId: "chemistry-bench",
    initialLabConfig: {
      mode: "ph",
      solutionKind: "strong-base",
      phMolarity: 0.1,
    },
    evidence: [
      "In pH mode, choose the strong-base solution kind.",
      "Lower the concentration to 0.010 M and verify pH is near 12.00.",
    ],
    misconceptions: [
      "Computing pH = −log10([OH⁻]) = 2 for a strong base.",
      "Forgetting that pH + pOH = 14 at 25 °C.",
    ],
    assessmentPrompt:
      "In pH mode with a strong base at 0.010 M, confirm the pH is near 12.00.",
    assessmentCondition: "mode_is:ph&&solution_kind_is:strong-base&&ph_near:12,0.05",
    sampleQuestion: "Why is a 0.010 M strong base at pH 12 rather than pH 2?",
    quickChecks: [
      {
        id: "base_kind",
        prompt: "Switch the pH bench to the strong-base solution kind.",
        expectedCondition: "mode_is:ph&&solution_kind_is:strong-base",
        hint: "Select strong base in the solution kind control.",
      },
      {
        id: "base_ph_12",
        prompt: "Set the concentration to 0.010 M and confirm pH ≈ 12.00.",
        expectedCondition: "ph_near:12,0.05",
        hint: "pOH = −log10(0.01) = 2, so pH = 14 − 2 = 12.",
      },
    ],
    predictionCheck: {
      question: "What is the pH of a 0.010 M strong base solution at 25 °C?",
      options: ["12", "2", "7", "14"],
      correctIndex: 0,
      explanation:
        "pOH = −log10(0.01) = 2, and pH = 14 − pOH = 12.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "How do you compute the pH of a strong base from its hydroxide concentration?",
      options: [
        "pOH = −log10([OH⁻]), then pH = 14 − pOH.",
        "pH = −log10([OH⁻]) directly.",
        "pH = 14 + log10([OH⁻]).",
        "pH equals the concentration divided by 14.",
      ],
      correctIndex: 0,
      explanation:
        "A strong base fully dissociates, so [OH⁻] equals its concentration; pOH = −log10([OH⁻]) and pH + pOH = 14 at 25 °C.",
    },
  },
  {
    id: "chem.solutions.dilution_factor_20",
    slug: "dilution-factor-20",
    title: "Dilution Factor 20: 2 M Stock to 0.10 M",
    subject: "science",
    type: "procedural",
    ageRange: [13, 99],
    description:
      "Dilute 25 mL of 2.00 M stock to 500 mL; the dilution factor is 20 and the final concentration is 0.10 M.",
    labId: "chemistry-bench",
    initialLabConfig: {
      mode: "dilution",
      stockMolarity: 2,
      stockVolumeMl: 25,
      finalVolumeMl: 100,
    },
    evidence: [
      "In dilution mode, keep stock at 2.00 M and 25 mL and raise the final volume to 500 mL.",
      "Verify the dilution factor is at least 20 and the final concentration is near 0.10 M.",
    ],
    misconceptions: [
      "Thinking adding solvent increases the number of solute moles.",
      "Dividing the final volume by the stock molarity instead of using C1V1 = C2V2.",
    ],
    assessmentPrompt:
      "In dilution mode, dilute 25 mL of 2.00 M stock to 500 mL and verify a dilution factor of at least 20 and concentration near 0.10 M.",
    assessmentCondition:
      "mode_is:dilution&&dilution_factor_gte:20&&molarity_near:0.1,0.005",
    sampleQuestion: "Why does solute concentration fall by exactly the dilution factor?",
    quickChecks: [
      {
        id: "dilution_factor_20",
        prompt: "Make the dilution factor at least 20 by raising final volume to 500 mL.",
        expectedCondition: "mode_is:dilution&&dilution_factor_gte:20",
        hint: "Factor = final volume / stock volume = 500/25 = 20.",
      },
      {
        id: "dilution_final_01m",
        prompt: "Confirm the final concentration is near 0.10 M.",
        expectedCondition: "molarity_near:0.1,0.005",
        hint: "C2 = C1V1/V2 = (2.00)(25)/500 = 0.10 M.",
      },
    ],
    predictionCheck: {
      question: "25 mL of 2.00 M solution is diluted to 500 mL. What is the final molarity?",
      options: ["0.10 M", "0.50 M", "1.00 M", "0.25 M"],
      correctIndex: 0,
      explanation: "C2 = C1V1/V2 = 2.00 × 25 / 500 = 0.10 M; the dilution factor is 20.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "During dilution with solvent, which quantity stays constant?",
      options: [
        "The moles of solute (proportional to C × V).",
        "The molarity of the solution.",
        "The volume of the solution.",
        "The dilution factor.",
      ],
      correctIndex: 0,
      explanation:
        "Adding solvent changes volume and concentration but not the amount of solute, giving C1V1 = C2V2.",
    },
  },
  {
    id: "chem.titration.equivalence_point",
    slug: "titration-equivalence-point",
    title: "Titration at Equivalence: pH 7",
    subject: "science",
    type: "procedural",
    ageRange: [15, 99],
    description:
      "Titrate 25 mL of 0.100 M strong acid with 0.100 M strong base and add exactly 25 mL of titrant to reach equivalence and pH 7.",
    labId: "chemistry-bench",
    initialLabConfig: {
      mode: "titration",
      analyteMolarity: 0.1,
      analyteVolumeMl: 25,
      titrantMolarity: 0.1,
      titrantVolumeMl: 0,
    },
    evidence: [
      "In titration mode with 0.100 M analyte (25 mL) and 0.100 M titrant, add 25.0 mL of base.",
      "Verify the equivalence point is reached and pH is near 7 within 0.1.",
    ],
    misconceptions: [
      "Thinking equivalence means the solution is acidic because acid started the titration.",
      "Adding half the equivalence volume (12.5 mL) to reach neutrality for a strong acid/strong base.",
    ],
    assessmentPrompt:
      "In titration mode, add 25 mL of 0.100 M strong base to 25 mL of 0.100 M strong acid and verify equivalence with pH near 7.",
    assessmentCondition:
      "mode_is:titration&&titrant_volume_near:25,0.5&&equivalence_reached&&ph_near:7,0.1",
    sampleQuestion: "Why is the pH exactly 7 at the equivalence point of a strong acid–strong base titration?",
    quickChecks: [
      {
        id: "titration_25ml",
        prompt: "Add about 25.0 mL of 0.100 M titrant.",
        expectedCondition: "mode_is:titration&&titrant_volume_near:25,0.5",
        hint: "Raise titrant volume to 25 mL: CaVa = CbVb → 0.1×25 = 0.1×25.",
      },
      {
        id: "titration_equivalence",
        prompt: "Confirm equivalence is reached and pH is near 7.",
        expectedCondition: "equivalence_reached&&ph_near:7,0.1",
        hint: "At equivalence the strong acid and base neutralize completely, leaving neutral water.",
      },
    ],
    predictionCheck: {
      question:
        "25.0 mL of 0.100 M HCl is titrated with 0.100 M NaOH. What volume of NaOH reaches the equivalence point?",
      options: ["25.0 mL", "12.5 mL", "50.0 mL", "100.0 mL"],
      correctIndex: 0,
      explanation: "CaVa = CbVb → Vb = (0.100 × 25.0)/0.100 = 25.0 mL.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "At the equivalence point of a strong acid titrated with a strong base, what is true?",
      options: [
        "Moles of H⁺ from the acid equal moles of OH⁻ added, and the resulting solution is neutral (pH ≈ 7 at 25 °C).",
        "The solution is strongly acidic because acid was the analyte.",
        "The pH equals the pKa of the acid.",
        "The titrant volume is always 50.0 mL.",
      ],
      correctIndex: 0,
      explanation:
        "Equivalence means the stoichiometric amounts match; for a strong acid and strong base, the only salt formed does not hydrolyze, so pH = 7 at 25 °C.",
    },
  },
  {
    id: "phys.optics.concave_virtual",
    slug: "concave-lens-virtual-image",
    title: "Concave Lens: Virtual, Upright, Reduced",
    subject: "science",
    type: "conceptual",
    ageRange: [14, 99],
    description:
      "Switch to a concave lens (f = −10 cm) with the object 10 cm away and see a virtual, upright image reduced to half the object's height.",
    labId: "ray-optics",
    initialLabConfig: {
      lensType: "convex",
      focalLengthCm: 10,
      objectDistanceCm: 30,
      screenDistanceCm: 15,
    },
    evidence: [
      "In Ray Optics mode, choose a concave lens with |f| = 10 cm and set the object distance to 10 cm.",
      "Verify the image is virtual (image_real_is:false), upright (image_inverted_is:false), and magnification is near +0.5.",
    ],
    misconceptions: [
      "Thinking a concave lens always forms a real image.",
      "Expecting a diverging lens to produce a magnified image.",
    ],
    assessmentPrompt:
      "Use a concave lens (f = 10 cm) with object distance 10 cm and confirm a virtual, upright image with magnification near 0.5.",
    assessmentCondition:
      "lens_type_is:concave&&image_real_is:false&&image_inverted_is:false&&magnification_near:0.5,0.05",
    sampleQuestion: "Why does a diverging lens always produce a virtual, upright, reduced image for a real object?",
    quickChecks: [
      {
        id: "concave_lens_type",
        prompt: "Switch the lens type to concave.",
        expectedCondition: "lens_type_is:concave",
        hint: "Choose Concave in the lens type control.",
      },
      {
        id: "concave_virtual_half",
        prompt: "Set object distance to 10 cm and verify a virtual, upright image with m ≈ 0.5.",
        expectedCondition: "image_real_is:false&&image_inverted_is:false&&magnification_near:0.5,0.05",
        hint: "For concave f = −10 cm, do = 10 cm: 1/di = 1/(−10) − 1/10 = −1/5 → di = −5 cm, m = −di/do = +0.5.",
      },
    ],
    predictionCheck: {
      question:
        "A concave lens has focal length −10 cm. An object sits 10 cm in front of it. What kind of image forms?",
      options: [
        "Virtual, upright, reduced (m = +0.5)",
        "Real, inverted, magnified (m = −2)",
        "Real, inverted, reduced (m = −0.5)",
        "No image forms at all",
      ],
      correctIndex: 0,
      explanation:
        "1/di = 1/f − 1/do = −1/10 − 1/10 = −1/5, so di = −5 cm and m = −di/do = +0.5: virtual, upright, half size.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "For a real object viewed through a concave (diverging) lens, the image is always:",
      options: [
        "Virtual, upright, and smaller than the object.",
        "Real, inverted, and larger than the object.",
        "Real, upright, and the same size as the object.",
        "Virtual, inverted, and larger than the object.",
      ],
      correctIndex: 0,
      explanation:
        "A diverging lens always yields di < 0 and 0 < m < 1 for a real object, so the image is virtual, upright, and reduced.",
    },
  },
  {
    id: "phys.optics.magnified_real_image",
    slug: "convex-lens-magnified-real-image",
    title: "Convex Lens: Magnified Real Image Between f and 2f",
    subject: "science",
    type: "procedural",
    ageRange: [14, 99],
    description:
      "Place the object 15 cm from a 10 cm convex lens so the image lands at 30 cm, magnification −2, and the screen focuses the magnified real image.",
    labId: "ray-optics",
    initialLabConfig: {
      lensType: "convex",
      focalLengthCm: 10,
      objectDistanceCm: 30,
      screenDistanceCm: 15,
    },
    evidence: [
      "In Ray Optics mode with convex f = 10 cm, set object distance 15 cm and screen distance 30 cm.",
      "Verify the image is real, inverted, magnified with m ≈ −2, and the screen is focused.",
    ],
    misconceptions: [
      "Thinking the image is magnified only when the object is beyond 2f.",
      "Forgetting the minus sign on magnification for an inverted real image.",
    ],
    assessmentPrompt:
      "With a convex lens f = 10 cm, place the object at 15 cm and screen at 30 cm; confirm a real, inverted, magnified image with m near −2 and the screen in focus.",
    assessmentCondition:
      "lens_type_is:convex&&image_real_is:true&&image_inverted_is:true&&image_magnified_is:true&&magnification_near:-2,0.1&&screen_focused",
    sampleQuestion: "Why does a convex lens magnify a real image when the object sits between f and 2f?",
    quickChecks: [
      {
        id: "convex_between_f_2f",
        prompt: "Set object distance to 15 cm with convex f = 10 cm and screen distance 30 cm.",
        expectedCondition: "lens_type_is:convex&&screen_focused",
        hint: "1/di = 1/10 − 1/15 = 1/30 → di = 30 cm, so the screen goes at 30 cm.",
      },
      {
        id: "convex_magnified_real",
        prompt: "Confirm the image is real, inverted, magnified, and m ≈ −2.",
        expectedCondition: "image_real_is:true&&image_inverted_is:true&&image_magnified_is:true&&magnification_near:-2,0.1",
        hint: "m = −di/do = −30/15 = −2.",
      },
    ],
    predictionCheck: {
      question:
        "A convex lens has f = 10 cm. An object sits 15 cm away. Where is the image and what is its magnification?",
      options: [
        "30 cm on the other side, m = −2 (real, inverted, magnified)",
        "30 cm on the same side, m = +2 (virtual, upright, magnified)",
        "15 cm on the other side, m = −1 (real, same size)",
        "At infinity",
      ],
      correctIndex: 0,
      explanation:
        "1/di = 1/10 − 1/15 = 1/30 → di = +30 cm; m = −di/do = −30/15 = −2, real, inverted, magnified.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "For a converging lens, when is the real image magnified?",
      options: [
        "When the object lies between f and 2f in front of the lens.",
        "When the object lies beyond 2f.",
        "Only when the object is inside f.",
        "Never; real images are always reduced.",
      ],
      correctIndex: 0,
      explanation:
        "With f < do < 2f, the image distance di > 2f > do, so |m| = di/do > 1 (magnified, inverted, real); beyond 2f the real image is reduced.",
    },
  },
  {
    id: "phys.optics.object_at_focus",
    slug: "convex-lens-object-at-focal-point",
    title: "Object at the Focal Point: Image at Infinity",
    subject: "science",
    type: "conceptual",
    ageRange: [14, 99],
    description:
      "Place the object exactly at the focal point of a convex lens (do = f) and see the outgoing rays leave parallel, with no finite real or virtual image.",
    labId: "ray-optics",
    initialLabConfig: {
      lensType: "convex",
      focalLengthCm: 10,
      objectDistanceCm: 30,
      screenDistanceCm: 15,
    },
    evidence: [
      "In Ray Optics mode with convex f = 10 cm, move the object distance to 10 cm (exactly at f).",
      "Verify the image is no longer real or inverted, and the screen cannot focus a finite image.",
    ],
    misconceptions: [
      "Expecting a finite real image when the object is exactly at the focal point.",
      "Thinking parallel outgoing rays form a focused screen image at any finite distance.",
    ],
    assessmentPrompt:
      "With a convex lens f = 10 cm, place the object at 10 cm (do = f) and verify the rays leave parallel: the image is at infinity, not real and not inverted, and no screen focus is possible.",
    assessmentCondition:
      "lens_type_is:convex&&focal_length_near:10,0.5&&object_distance_near:10,0.5&&rays_visible_is:true",
    sampleQuestion: "Why does an object placed exactly at the focal point produce parallel outgoing rays?",
    quickChecks: [
      {
        id: "focus_object_10",
        prompt: "Set object distance to 10 cm with convex f = 10 cm.",
        expectedCondition: "lens_type_is:convex&&focal_length_near:10,0.5&&object_distance_near:10,0.5",
        hint: "With f = 10 cm, move the object to do = 10 cm.",
      },
      {
        id: "focus_no_real_image",
        prompt: "Confirm the image is not real and not inverted (it is at infinity).",
        expectedCondition: "image_real_is:false&&image_inverted_is:false",
        hint: "At do = f the outgoing rays are parallel, so there is no finite image.",
      },
    ],
    predictionCheck: {
      question:
        "Where does an object placed exactly at the focal point of a convex lens form its image?",
      options: [
        "At infinity: the refracted rays leave parallel and never focus at a finite point.",
        "At 2f on the opposite side.",
        "At the lens itself, upright and magnified.",
        "At the focal point on the same side, virtual.",
      ],
      correctIndex: 0,
      explanation:
        "Thin-lens equation 1/f = 1/do + 1/di diverges as do → f: the refracted rays become parallel, forming no finite image (image at infinity).",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "Why does a convex lens with the object exactly at its focal point form no finite image?",
      options: [
        "Rays from a point at the focal point emerge parallel after the lens, so they never converge at a finite distance.",
        "The lens stops refracting rays at that distance.",
        "The object becomes virtual and cancels the lens.",
        "The magnification is exactly zero.",
      ],
      correctIndex: 0,
      explanation:
        "Every ray from a point in the focal plane is refracted parallel to the principal axis, so the image is formally at infinity (do = f ⇒ 1/di = 0).",
    },
  },
  {
    id: "math.prob.base_rate_neglect",
    slug: "basis-rate-fallacy-posterior",
    title: "Base-Rate Neglect: Rare Disease Posterior",
    subject: "math",
    type: "conceptual",
    ageRange: [15, 99],
    description:
      "With prior 1%, sensitivity 95%, and false-positive 5%, see that a positive test implies only about 16% probability of disease — not 95%.",
    labId: "probability-bayes",
    initialLabConfig: {
      mode: "bayes",
      prior: 0.5,
      sensitivity: 0.9,
      falsePositive: 0.1,
    },
    evidence: [
      "In Bayes mode, set prior 1%, sensitivity 95%, and false-positive rate 5%.",
      "Verify the posterior P(disease | positive) is between 0.14 and 0.18 (about 16%).",
    ],
    misconceptions: [
      "Thinking a 95%-sensitive positive test means a 95% chance of disease.",
      "Ignoring the base rate (prior) when interpreting a positive result.",
    ],
    assessmentPrompt:
      "In Bayes mode with prior 1%, sensitivity 95%, and false-positive rate 5%, confirm the posterior is between 0.14 and 0.18.",
    assessmentCondition:
      "mode_is:bayes&&prior_near:0.01,0.005&&sensitivity_near:0.95,0.02&&posterior_gte:0.14&&posterior_lte:0.18",
    sampleQuestion: "Why does a positive test for a rare disease often still mean the disease is unlikely?",
    quickChecks: [
      {
        id: "base_rate_inputs",
        prompt: "Set prior 1% and sensitivity 95% with false-positive rate 5%.",
        expectedCondition: "mode_is:bayes&&prior_near:0.01,0.005&&sensitivity_near:0.95,0.02",
        hint: "Use the prior, sensitivity, and false-positive sliders.",
      },
      {
        id: "base_rate_posterior",
        prompt: "Confirm the posterior is between 0.14 and 0.18.",
        expectedCondition: "posterior_gte:0.14&&posterior_lte:0.18",
        hint: "P(D|+) = (0.95×0.01)/((0.95×0.01)+(0.05×0.99)) = 0.0095/0.059 = 0.161.",
      },
    ],
    predictionCheck: {
      question:
        "A disease has prevalence 1%. A test has sensitivity 95% and false-positive rate 5%. What is P(disease | positive test)?",
      options: ["About 16%", "About 95%", "About 50%", "About 1%"],
      correctIndex: 0,
      explanation:
        "P(D|+) = (0.95·0.01)/(0.95·0.01 + 0.05·0.99) = 0.0095/(0.0095 + 0.0495) ≈ 0.161 ≈ 16%.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "Why is the posterior after a positive test much lower than the test's 95% sensitivity?",
      options: [
        "Because the disease is rare, the many more healthy people produce many false positives that swamp the true positives.",
        "Because sensitivity is always lower than 50%.",
        "Because the test's false-positive rate is 0 in this setting.",
        "Because the prior must be subtracted from the sensitivity.",
      ],
      correctIndex: 0,
      explanation:
        "With low prevalence, the healthy group is much larger; even a 5% false-positive rate produces more false positives (0.0495) than true positives (0.0095), so the posterior is ~16%.",
    },
  },
  {
    id: "math.prob.high_specificity",
    slug: "specificity-posterior-jump",
    title: "Specificity Sharply Raises the Posterior",
    subject: "math",
    type: "procedural",
    ageRange: [15, 99],
    description:
      "Lower the false-positive rate from 5% to 0.5% at prior 1% and watch the posterior jump from ~16% to roughly 67%.",
    labId: "probability-bayes",
    initialLabConfig: {
      mode: "bayes",
      prior: 0.01,
      sensitivity: 0.99,
      falsePositive: 0.05,
    },
    evidence: [
      "In Bayes mode with prior 1% and sensitivity 99%, lower the false-positive rate to 0.5%.",
      "Verify the posterior P(disease | positive) is between 0.60 and 0.72.",
    ],
    misconceptions: [
      "Thinking lowering false positives slightly barely changes the posterior.",
      "Believing specificity matters only for healthy people and not for interpretation.",
    ],
    assessmentPrompt:
      "In Bayes mode, set false-positive rate near 0.005 with prior 1% and sensitivity 99% and confirm the posterior is between 0.60 and 0.72.",
    assessmentCondition:
      "mode_is:bayes&&false_positive_near:0.005,0.001&&posterior_gte:0.6&&posterior_lte:0.72",
    sampleQuestion: "Why does cutting false positives tenfold make the same positive test far more convincing?",
    quickChecks: [
      {
        id: "specificity_inputs",
        prompt: "Set the false-positive rate near 0.005 (0.5%) with prior 1% and sensitivity 99%.",
        expectedCondition: "mode_is:bayes&&false_positive_near:0.005,0.001",
        hint: "Drag the false-positive slider down to 0.005.",
      },
      {
        id: "specificity_posterior",
        prompt: "Confirm the posterior is between 0.60 and 0.72.",
        expectedCondition: "posterior_gte:0.6&&posterior_lte:0.72",
        hint: "P(D|+) = (0.99×0.01)/((0.99×0.01)+(0.005×0.99)) = 0.0099/0.01485 ≈ 0.667.",
      },
    ],
    predictionCheck: {
      question:
        "With prior 1%, sensitivity 99%, and false-positive rate 0.5%, what is P(disease | positive test)?",
      options: ["About 67%", "About 17%", "About 99%", "About 5%"],
      correctIndex: 0,
      explanation:
        "P(D|+) = 0.0099/(0.0099 + 0.005×0.99) = 0.0099/0.01485 ≈ 0.667, roughly two-thirds.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "Why does a lower false-positive rate raise the posterior probability of disease given a positive test?",
      options: [
        "Fewer false positives shrink the positive-test denominator, so the same true positives make up a larger share of positives.",
        "It changes the prior probability of disease.",
        "It lowers the sensitivity of the test.",
        "It makes the disease more common in the population.",
      ],
      correctIndex: 0,
      explanation:
        "Posterior = TP/(TP + FP); reducing the false-positive rate reduces FP and thus increases the fraction of positives that are true positives.",
    },
  },
  {
    id: "math.prob.simulation_posterior",
    slug: "simulated-posterior-convergence",
    title: "Simulated Posterior Approaches Bayes' Rule",
    subject: "math",
    type: "procedural",
    ageRange: [15, 99],
    description:
      "Run 1000+ seeded trials at prior 1%, sensitivity 99%, false-positive 5% and watch the observed posterior among positive tests converge toward the theoretical 16.7%.",
    labId: "probability-bayes",
    initialLabConfig: {
      mode: "simulation",
      prior: 0.01,
      sensitivity: 0.99,
      falsePositive: 0.05,
      samples: 0,
      seed: 42,
    },
    evidence: [
      "In Simulation mode with seed 42, run at least 1000 trials at prior 1%, sensitivity 99%, false-positive 5%.",
      "Verify the observed posterior among positive tests is near 0.17 (within 0.08).",
    ],
    misconceptions: [
      "Thinking the observed posterior is simply the sensitivity.",
      "Believing a few trials give a stable estimate of the posterior.",
    ],
    assessmentPrompt:
      "In Simulation mode with seed 42, run at least 1000 trials and confirm the observed posterior is near 0.17 (tolerance 0.08).",
    assessmentCondition:
      "mode_is:simulation&&samples_gte:1000&&observed_posterior_near:0.17,0.08",
    sampleQuestion: "Why does the simulated posterior bounce around at low trial counts but stabilize with many trials?",
    quickChecks: [
      {
        id: "sim_posterior_samples",
        prompt: "Run at least 1000 seeded trials in Simulation mode.",
        expectedCondition: "mode_is:simulation&&samples_gte:1000",
        hint: "Raise the sample count to 1000 or more.",
      },
      {
        id: "sim_posterior_near",
        prompt: "Confirm the observed posterior is near 0.17 (within 0.08).",
        expectedCondition: "observed_posterior_near:0.17,0.08",
        hint: "Among positives, true positives ≈ 1%×99% and false positives ≈ 99%×5%, giving ~0.167.",
      },
    ],
    predictionCheck: {
      question:
        "With prior 1%, sensitivity 99%, and false-positive rate 5%, what is the theoretical P(disease | positive test)?",
      options: ["About 16.7%", "About 99%", "About 5%", "About 1%"],
      correctIndex: 0,
      explanation:
        "P(D|+) = 0.0099/(0.0099 + 0.0495) = 0.0099/0.0594 ≈ 0.1667, about 16.7%.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "How does the observed posterior in simulation mode relate to Bayes' theorem?",
      options: [
        "It is the fraction of positive tests that came from true cases in the simulated sample, converging to the theoretical posterior as trials increase.",
        "It equals the prior probability regardless of the test results.",
        "It always equals the sensitivity exactly.",
        "It is unrelated to Bayes' theorem because it comes from random trials.",
      ],
      correctIndex: 0,
      explanation:
        "Simulated trials realize the same conditional frequencies as Bayes' theorem; as n grows, TP/(TP+FP) converges to P(D|+).",
    },
  },
  {
    id: "math.linalg.rotation_90",
    slug: "matrix-rotation-90",
    title: "90° Rotation Matrix",
    subject: "math",
    type: "representational",
    ageRange: [15, 99],
    description:
      "Set M = [[0,−1],[1,0]] so (1,0) rotates to (0,1) and (0,1) rotates to (−1,0), a 90° counterclockwise turn with determinant 1.",
    labId: "linear-algebra",
    initialLabConfig: {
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
    evidence: [
      "In Transform mode, edit M so its columns are (0,1) and (−1,0).",
      "Verify determinant 1 and the matrix entries match M = [[0,−1],[1,0]].",
    ],
    misconceptions: [
      "Swapping the signs of the columns (which would rotate clockwise or reflect).",
      "Thinking a rotation changes the square's area.",
    ],
    assessmentPrompt:
      "In Transform mode, build the 90° rotation M = [[0,−1],[1,0]] and verify determinant 1.",
    assessmentCondition:
      "mode_is:transform&&m00_near:0,0.05&&m01_near:-1,0.05&&m10_near:1,0.05&&m11_near:0,0.05&&determinant_near:1,0.05",
    sampleQuestion: "Why does rotating the plane by 90° keep the unit square's area at 1?",
    quickChecks: [
      {
        id: "rotation_columns",
        prompt: "Set m00 = 0, m01 = −1, m10 = 1, m11 = 0.",
        expectedCondition: "m00_near:0,0.05&&m01_near:-1,0.05&&m10_near:1,0.05&&m11_near:0,0.05",
        hint: "The image of (1,0) is (0,1) and the image of (0,1) is (−1,0).",
      },
      {
        id: "rotation_determinant",
        prompt: "Confirm the rotation preserves area: determinant 1.",
        expectedCondition: "determinant_near:1,0.05",
        hint: "det = 0·0 − (−1)·1 = 1.",
      },
    ],
    predictionCheck: {
      question: "The matrix M = [[0,−1],[1,0]] is applied to the vector (1,0). What is M·(1,0)?",
      options: ["(0,1)", "(1,0)", "(0,−1)", "(−1,0)"],
      correctIndex: 0,
      explanation:
        "The first column is the image of (1,0), which is (0,1): a 90° counterclockwise rotation.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "What transformation does M = [[0,−1],[1,0]] represent?",
      options: [
        "A 90° counterclockwise rotation of the plane.",
        "A reflection across the x-axis.",
        "A horizontal shear.",
        "A projection collapse onto a line (det = 0).",
      ],
      correctIndex: 0,
      explanation:
        "(1,0) → (0,1) and (0,1) → (−1,0); both are 90° counterclockwise turns, and det = 1 preserves area and orientation.",
    },
  },
  {
    id: "math.linalg.projection_rank1",
    slug: "matrix-rank-one-projection",
    title: "Rank-1 Matrix Collapses Area to Zero",
    subject: "math",
    type: "conceptual",
    ageRange: [15, 99],
    description:
      "Set M = [[1,0],[0,0]] so the plane projects onto the x-axis: determinant 0, unit-square area 0, and basis columns become dependent.",
    labId: "linear-algebra",
    initialLabConfig: {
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
    evidence: [
      "In Transform mode, set M = [[1,0],[0,0]] by reducing m11 to 0.",
      "Verify the determinant and unit-square area are 0 while trace is 1.",
    ],
    misconceptions: [
      "Thinking a matrix with det = 0 still maps the plane onto a 2D region.",
      "Believing a zero determinant always means all entries are zero.",
    ],
    assessmentPrompt:
      "In Transform mode, build M = [[1,0],[0,0]] and confirm determinant 0, trace 1, and unit-square area 0.",
    assessmentCondition:
      "mode_is:transform&&m00_near:1,0.05&&m01_near:0,0.05&&m10_near:0,0.05&&m11_near:0,0.05&&determinant_near:0,0.02&&trace_near:1,0.05&&unit_square_area_near:0,0.02",
    sampleQuestion: "Why does a matrix with determinant 0 squash the unit square's area to zero?",
    quickChecks: [
      {
        id: "projection_matrix",
        prompt: "Set m11 = 0 with m00 = 1, m01 = 0, m10 = 0 to project onto the x-axis.",
        expectedCondition: "m00_near:1,0.05&&m01_near:0,0.05&&m10_near:0,0.05&&m11_near:0,0.05",
        hint: "Change m11 from 1 to 0 in the matrix controls.",
      },
      {
        id: "projection_det_zero",
        prompt: "Confirm determinant 0, trace 1, and unit-square area 0.",
        expectedCondition: "determinant_near:0,0.02&&trace_near:1,0.05&&unit_square_area_near:0,0.02",
        hint: "det = 1·0 − 0·0 = 0, trace = 1 + 0 = 1, area = |det| = 0.",
      },
    ],
    predictionCheck: {
      question: "What is the determinant of the projection matrix M = [[1,0],[0,0]]?",
      options: ["0", "1", "−1", "2"],
      correctIndex: 0,
      explanation: "det = (1)(0) − (0)(0) = 0, so the transformation collapses the plane onto the x-axis.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "What does det(M) = 0 mean geometrically for a 2×2 matrix M?",
      options: [
        "The transformation collapses the plane onto a line or a point, so area is scaled by 0 and the columns are linearly dependent.",
        "The transformation is always the identity.",
        "The transformation rotates the plane by 0°.",
        "The transformation is invertible but area-preserving.",
      ],
      correctIndex: 0,
      explanation:
        "|det| is the area scale factor; det = 0 means the two columns are dependent, the image has dimension < 2, and no inverse exists.",
    },
  },
  {
    id: "math.linalg.composition_order",
    slug: "composition-order-mn-vs-nm",
    title: "Composition Order: MN Is Not NM",
    subject: "math",
    type: "conceptual",
    ageRange: [16, 99],
    description:
      "In Compose mode, combine a shear M with a 90° rotation N and compare applying N first (MN) versus M first (NM), which generally differ.",
    labId: "linear-algebra",
    initialLabConfig: {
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
    evidence: [
      "Switch to Compose mode and set M = [[1,1],[0,1]] (a shear) and N = [[0,−1],[1,0]] (a 90° rotation).",
      "Choose order NM and verify the lab reports composition order NM.",
    ],
    misconceptions: [
      "Thinking matrix multiplication commutes (M·N = N·M).",
      "Confusing which matrix is applied first in the product MN.",
    ],
    assessmentPrompt:
      "In Compose mode with M = [[1,1],[0,1]] and N = [[0,−1],[1,0]], select order NM and verify composition order NM is active.",
    assessmentCondition:
      "mode_is:compose&&composition_order_is:NM&&m00_near:1,0.05&&m01_near:1,0.05&&m10_near:0,0.05&&m11_near:1,0.05",
    sampleQuestion: "Why does composing a shear and a rotation give different results depending on order?",
    quickChecks: [
      {
        id: "composition_mode",
        prompt: "Switch the lab to Compose mode.",
        expectedCondition: "mode_is:compose",
        hint: "Use the mode control to open Compose.",
      },
      {
        id: "composition_nm",
        prompt: "Set M to the shear, N to the rotation, and choose order NM.",
        expectedCondition: "composition_order_is:NM&&m01_near:1,0.05",
        hint: "Pick the NM order after editing both matrices.",
      },
    ],
    predictionCheck: {
      question:
        "For M = [[1,1],[0,1]] and N = [[0,−1],[1,0]], do the products M·N and N·M give the same matrix?",
      options: [
        "No; matrix multiplication is not commutative, so the results differ.",
        "Yes; all 2×2 matrix products are equal regardless of order.",
        "Yes, because both have determinant 1.",
        "They differ only if one matrix is singular.",
      ],
      correctIndex: 0,
      explanation:
        "M·N = [[1,−1],[1,0]] while N·M = [[0,−1],[1,1]]; composing transformations in a different order changes the final map.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "In composition mode with order MN, which transformation happens first?",
      options: [
        "N is applied first, then M.",
        "M is applied first, then N.",
        "Both matrices are applied simultaneously.",
        "Only M is applied; N is ignored.",
      ],
      correctIndex: 0,
      explanation:
        "Matrix products act right-to-left on column vectors: M·N·v means N acts on v first, and then M acts on the result.",
    },
  },
  {
    id: "bio.genetics.testcross_heterozygote",
    slug: "testcross-a-hybrid-with-recessive",
    title: "Testcross: Revealing an Unknown Genotype",
    subject: "science",
    type: "procedural",
    ageRange: [13, 99],
    description:
      "Cross a heterozygote Aa with a recessive aa and see the 1:1 dominant-to-recessive phenotype ratio that identifies the unknown genotype.",
    labId: "genetics",
    initialLabConfig: {
      mode: "punnett",
      parent1: "AA",
      parent2: "AA",
      inheritanceMode: "autosomal_recessive",
      offspringCount: 100,
      seed: 42,
    },
    evidence: [
      "Set Parent 1 to Aa and Parent 2 to aa in Punnett mode.",
      "Verify the dominant-to-recessive phenotype ratio is near 1:1.",
    ],
    misconceptions: [
      "Expecting a 3:1 ratio from Aa × aa.",
      "Thinking a testcross uses two heterozygotes.",
    ],
    assessmentPrompt:
      "In Punnett mode, cross Aa × aa and verify the phenotype ratio is near 1:1.",
    assessmentCondition:
      "mode_is:punnett&&parent1_is:Aa&&parent2_is:aa&&phenotype_ratio_near:1,0.05",
    sampleQuestion: "Why does a 1:1 ratio mean the unknown parent was heterozygous?",
    quickChecks: [
      {
        id: "testcross_parents",
        prompt: "Set Parent 1 to Aa and Parent 2 to aa.",
        expectedCondition: "mode_is:punnett&&parent1_is:Aa&&parent2_is:aa",
        hint: "Choose Aa for Parent 1 and aa for Parent 2.",
      },
      {
        id: "testcross_ratio",
        prompt: "Confirm the dominant-to-recessive phenotype ratio is near 1:1.",
        expectedCondition: "phenotype_ratio_near:1,0.05",
        hint: "The four cells are Aa, Aa, aa, aa: two dominant and two recessive.",
      },
    ],
    predictionCheck: {
      question: "An Aa parent is crossed with an aa parent. What phenotype ratio is expected among offspring?",
      options: ["1:1 dominant : recessive", "3:1 dominant : recessive", "All dominant", "All recessive"],
      correctIndex: 0,
      explanation:
        "The Punnett square gives Aa, Aa, aa, aa — 2 dominant : 2 recessive, a 1:1 ratio.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "Why is a testcross performed with a recessive homozygote (aa)?",
      options: [
        "The recessive parent contributes only recessive alleles, so the offspring's phenotypes directly reveal which alleles the unknown parent carried.",
        "Because recessive parents always produce more offspring.",
        "Because it guarantees all offspring are dominant.",
        "Because it creates new alleles in the unknown parent.",
      ],
      correctIndex: 0,
      explanation:
        "An aa parent cannot mask a dominant allele; any dominant offspring must have received 'A' from the unknown parent, exposing whether it was AA or Aa.",
    },
  },
  {
    id: "bio.genetics.autosomal_dominant_cross",
    slug: "autosomal-dominant-pedigree-cross",
    title: "Autosomal Dominant Inheritance: Aa × Aa",
    subject: "science",
    type: "conceptual",
    ageRange: [13, 99],
    description:
      "Switch inheritance to autosomal dominant for an Aa × Aa cross and see that the 3:1 ratio now describes affected-to-unaffected offspring.",
    labId: "genetics",
    initialLabConfig: {
      mode: "punnett",
      parent1: "AA",
      parent2: "AA",
      inheritanceMode: "autosomal_recessive",
      offspringCount: 100,
      seed: 42,
    },
    evidence: [
      "In Punnett mode, keep both parents Aa and switch inheritance to autosomal dominant.",
      "Verify the dominant-to-recessive phenotype ratio remains near 3:1 and the inheritance mode is autosomal dominant.",
    ],
    misconceptions: [
      "Thinking a dominant trait requires homozygous AA parents.",
      "Believing dominant traits skip generations similarly to recessive traits.",
    ],
    assessmentPrompt:
      "In Punnett mode, set both parents to Aa and switch inheritance to autosomal dominant; confirm the 3:1 ratio.",
    assessmentCondition:
      "mode_is:punnett&&inheritance_mode_is:autosomal_dominant&&parent1_is:Aa&&parent2_is:Aa&&phenotype_ratio_near:3,0.1",
    sampleQuestion: "How does changing the inheritance model change who is affected in Aa × Aa?",
    quickChecks: [
      {
        id: "dominant_mode",
        prompt: "Switch the inheritance model to autosomal dominant.",
        expectedCondition: "mode_is:punnett&&inheritance_mode_is:autosomal_dominant",
        hint: "Select Autosomal dominant in the inheritance mode control.",
      },
      {
        id: "dominant_ratio",
        prompt: "With Aa × Aa, confirm the phenotype ratio is near 3:1.",
        expectedCondition: "parent1_is:Aa&&parent2_is:Aa&&phenotype_ratio_near:3,0.1",
        hint: "Three of four offspring carry at least one A allele; only aa is unaffected.",
      },
    ],
    predictionCheck: {
      question:
        "Under autosomal dominant inheritance, two heterozygous parents (Aa × Aa) have what chance of an affected child?",
      options: ["75% (3/4)", "25% (1/4)", "50% (1/2)", "100%"],
      correctIndex: 0,
      explanation:
        "In Aa × Aa, three of the four equally likely genotypes (AA, Aa, Aa) contain the dominant allele, giving 3/4 = 75% affected.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "Under autosomal dominant inheritance with complete dominance, which offspring genotypes are affected?",
      options: [
        "AA and Aa are affected; only aa is unaffected.",
        "Only aa is affected.",
        "Only AA is affected.",
        "Aa and aa are affected; only AA is unaffected.",
      ],
      correctIndex: 0,
      explanation:
        "A single dominant allele causes the trait, so AA and Aa show it while aa does not; hence an affected child must have at least one affected parent.",
    },
  },
  {
    id: "bio.genetics.simulated_offspring",
    slug: "seeded-offspring-simulation",
    title: "Seeded Simulation: 200 Offspring from Aa × Aa",
    subject: "science",
    type: "procedural",
    ageRange: [13, 99],
    description:
      "Run 200 seeded offspring from Aa × Aa under autosomal recessive inheritance and compare the observed affected count with the expected 1/4.",
    labId: "genetics",
    initialLabConfig: {
      mode: "punnett",
      parent1: "AA",
      parent2: "AA",
      inheritanceMode: "autosomal_recessive",
      offspringCount: 0,
      seed: 42,
    },
    evidence: [
      "In Punnett mode, set parents Aa × Aa with autosomal recessive inheritance and 200 seeded offspring.",
      "Verify at least 35 simulated offspring are affected (expected around 50, about 25%).",
    ],
    misconceptions: [
      "Expecting exactly 50 affected in a finite sample of 200.",
      "Thinking the seed changes the underlying 1/4 probability.",
    ],
    assessmentPrompt:
      "In Punnett mode, cross Aa × Aa (autosomal recessive), simulate 200 offspring with seed 42, and confirm at least 35 are affected.",
    assessmentCondition:
      "mode_is:punnett&&parent1_is:Aa&&parent2_is:Aa&&inheritance_mode_is:autosomal_recessive&&affected_count_gte:35",
    sampleQuestion: "Why does the simulated affected count differ from exactly 25% even though each child has a 1/4 chance?",
    quickChecks: [
      {
        id: "sim_parents_mode",
        prompt: "Set Aa × Aa with autosomal recessive inheritance and 200 offspring.",
        expectedCondition:
          "mode_is:punnett&&parent1_is:Aa&&parent2_is:Aa&&inheritance_mode_is:autosomal_recessive",
        hint: "Choose Aa for both parents and set the offspring count slider to 200.",
      },
      {
        id: "sim_affected_count",
        prompt: "Confirm at least 35 simulated offspring are affected.",
        expectedCondition: "affected_count_gte:35",
        hint: "With seed 42 and 200 offspring the lab's deterministic PRNG gives about 42 affected.",
      },
    ],
    predictionCheck: {
      question:
        "Each offspring from Aa × Aa (autosomal recessive) independently has a 1/4 chance of being affected. In 200 offspring, about how many are expected to be affected?",
      options: ["About 50", "About 25", "About 100", "About 10"],
      correctIndex: 0,
      explanation:
        "Expected affected = 200 × 1/4 = 50, though random sampling gives a number around 50 rather than exactly 50.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "Why does a simulation with a fixed seed still give an affected count different from exactly 25%?",
      options: [
        "The seed makes the random draws reproducible, but a finite sample still has sampling variability around the theoretical 25%.",
        "The seed changes each offspring's probability to 1/2.",
        "Because the simulation ignores the parents' genotypes.",
        "Because a seeded PRNG always produces exact proportions.",
      ],
      correctIndex: 0,
      explanation:
        "A seed fixes the sequence of random draws (reproducibility), not the sample proportion; finite samples fluctuate around the expected probability.",
    },
  },
  {
    id: "cs.logic.xor_gates",
    slug: "xor-gates-and-or-not",
    title: "Build XOR from AND/OR/NOT",
    subject: "cs",
    type: "procedural",
    ageRange: [13, 99],
    description:
      "Wire an XOR circuit from AND, OR, and NOT gates, then verify all four truth-table rows to confirm it outputs 1 only when inputs differ.",
    labId: "digital-logic",
    initialLabConfig: {
      initialPreset: "or_only",
      inputA: false,
      inputB: false,
    },
    evidence: [
      "XOR = (A OR B) AND NOT(A AND B); the truth table matches difference.",
      "Verify all four rows so 1 + 1 returns 0 and 1 + 0 returns 1.",
    ],
    misconceptions: [
      "OR is XOR.",
      "XOR can be built with two gates.",
    ],
    assessmentPrompt:
      "Build a circuit that outputs XOR(A, B) using AND, OR, and NOT gates, then verify the truth table.",
    assessmentCondition: "implements_xor&&truth_table_complete",
    sampleQuestion: "Why does XOR need both an OR and an AND/NOT branch to match its truth table?",
    quickChecks: [
      {
        id: "xor_build",
        prompt: "Wire an XOR circuit and verify its truth table.",
        expectedCondition: "implements_xor&&truth_table_complete",
        hint: "Use (A OR B) AND NOT(A AND B): add an AND, a NOT, and an AND to combine with the OR.",
      },
      {
        id: "xor_cap",
        prompt: "Keep the XOR circuit at four gates or fewer.",
        expectedCondition: "implements_xor&&gate_count_lte:4",
        hint: "One AND, one NOT, one OR, and one final AND is enough.",
      },
    ],
    predictionCheck: {
      question: "What does XOR(1, 1) output?",
      options: ["0", "1"],
      correctIndex: 0,
      explanation: "XOR outputs 1 only when the two inputs differ, so 1 XOR 1 = 0.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "Which expression correctly builds XOR from AND, OR, and NOT?",
      options: [
        "(A OR B) AND NOT(A AND B)",
        "A OR B",
        "(A AND B) OR NOT(A OR B)",
        "NOT(A OR B)",
      ],
      correctIndex: 0,
      explanation: "OR gives 'at least one 1', NOT(AND) removes the both-1 case, and AND combines them into exactly-one.",
    },
  },
  {
    id: "cs.logic.half_adder",
    slug: "half-adder-xor-and",
    title: "Half Adder from XOR + AND",
    subject: "cs",
    type: "representational",
    ageRange: [13, 99],
    description:
      "Extend an XOR circuit into a half adder by adding an AND gate for the carry output, then verify the full truth table.",
    labId: "digital-logic",
    initialLabConfig: {
      initialPreset: "xor_no_carry",
      inputA: false,
      inputB: false,
    },
    evidence: [
      "Sum = XOR, carry = AND; 1 + 1 gives sum 0 and carry 1.",
      "Verify all four rows with both sum and carry wired.",
    ],
    misconceptions: [
      "Carry is XOR.",
      "Sum is AND.",
    ],
    assessmentPrompt:
      "Complete the half adder so sum is XOR(A, B) and carry is AND(A, B), then verify the truth table.",
    assessmentCondition: "implements_half_adder&&truth_table_complete",
    sampleQuestion: "Why does 1 + 1 in binary produce sum 0 with carry 1?",
    quickChecks: [
      {
        id: "ha_carry",
        prompt: "Wire a carry output equal to A AND B and verify the truth table.",
        expectedCondition: "implements_half_adder&&truth_table_complete",
        hint: "Add an AND gate on A and B and connect it to the carry wire.",
      },
      {
        id: "ha_carry_only",
        prompt: "Connect a carry wire to a gate that outputs A AND B.",
        expectedCondition: "implements_half_adder",
        hint: "The carry wire must be wired; the existing XOR circuit stays as the sum.",
      },
    ],
    predictionCheck: {
      question: "A half adder receives A = 1 and B = 1. What are (sum, carry)?",
      options: ["sum 0, carry 1", "sum 1, carry 1", "sum 0, carry 0", "sum 1, carry 0"],
      correctIndex: 0,
      explanation: "Binary 1 + 1 = 10, so the sum bit is 0 and the carry bit is 1.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "In a half adder, which two logic functions produce the sum and carry outputs?",
      options: [
        "Sum = XOR(A, B); Carry = AND(A, B)",
        "Sum = AND(A, B); Carry = XOR(A, B)",
        "Sum = OR(A, B); Carry = NOT(A)",
        "Sum = NOT(A); Carry = NAND(A, B)",
      ],
      correctIndex: 0,
      explanation: "Sum is 1 only when exactly one input is 1 (XOR); carry is 1 only when both inputs are 1 (AND).",
    },
  },
  {
    id: "cs.logic.nand_xor",
    slug: "xor-from-four-nands",
    title: "XOR from Four NANDs",
    subject: "cs",
    type: "procedural",
    ageRange: [13, 99],
    description:
      "Realize XOR using only NAND gates and at most four gates, showing that NAND alone is functionally complete.",
    labId: "digital-logic",
    initialLabConfig: {
      initialPreset: "nand_xor_redundant",
      inputA: false,
      inputB: false,
    },
    evidence: [
      "Four NAND gates implement XOR; NAND alone is functionally complete.",
      "Remove the redundant gate and verify the truth table with at most four NANDs.",
    ],
    misconceptions: [
      "NAND is not universal.",
      "XOR needs an AND gate.",
    ],
    assessmentPrompt:
      "Simplify the NAND-only circuit to at most four gates that implement XOR, then verify the truth table.",
    assessmentCondition: "implements_xor&&nand_only&&gate_count_lte:4&&truth_table_complete",
    sampleQuestion: "Why is NAND called a universal gate?",
    quickChecks: [
      {
        id: "nand_four",
        prompt: "Delete the extra gate so only four NAND gates remain and verify the truth table.",
        expectedCondition: "implements_xor&&nand_only&&gate_count_lte:4&&truth_table_complete",
        hint: "n1 = NAND(A,B); n2 = NAND(A,n1); n3 = NAND(B,n1); n4 = NAND(n2,n3). Delete n5.",
      },
      {
        id: "nand_only_check",
        prompt: "Build XOR using only NAND gates.",
        expectedCondition: "implements_xor&&nand_only",
        hint: "Every gate must be NAND; the OR/AND/NOT XOR is not allowed here.",
      },
    ],
    predictionCheck: {
      question: "How many NAND gates are needed for a minimal XOR?",
      options: ["1", "2", "4", "6"],
      correctIndex: 2,
      explanation: "Four NAND gates suffice: n1 = NAND(A,B), n2 = NAND(A,n1), n3 = NAND(B,n1), n4 = NAND(n2,n3).",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "Why does the NAND-only XOR circuit prove NAND is functionally complete?",
      options: [
        "Because NOT, AND, and OR can all be built from NAND, and any Boolean function can be built from those.",
        "Because NAND has the same truth table as XOR.",
        "Because NAND gates cannot be combined.",
        "Because NAND is faster than XOR.",
      ],
      correctIndex: 0,
      explanation: "NAND can implement NOT (NAND(x,x)), AND (NOT of NAND), and OR (De Morgan), so it can build any circuit.",
    },
  },
  {
    id: "cs.algo.binary_search",
    slug: "binary-search-sorted-array",
    title: "Binary Search on a Sorted Array",
    subject: "cs",
    type: "procedural",
    ageRange: [13, 99],
    description:
      "Trace binary search for target 23 in a fixed sorted 10-element array and find it in at most 4 comparisons.",
    labId: "algorithms",
    initialLabConfig: {
      algorithm: "binary_search",
      array: [2, 5, 8, 12, 16, 23, 38, 56, 72, 91],
      target: 23,
    },
    evidence: [
      "Target 23 in the fixed 10-element array is found in ≤4 comparisons by halving the range.",
      "Repeatedly check the middle element and discard the half that cannot contain the target.",
    ],
    misconceptions: [
      "Binary search works on unsorted arrays.",
      "It scans every element.",
    ],
    assessmentPrompt:
      "Use binary search to find 23 in the sorted array and confirm it takes at most 4 comparisons.",
    assessmentCondition: "algorithm_is:binary_search&&target_found&&comparisons_lte:4",
    sampleQuestion: "Why does halving the search range each probe give logarithmic comparisons?",
    quickChecks: [
      {
        id: "bs_find",
        prompt: "Run binary search on the default array until target 23 is found.",
        expectedCondition: "algorithm_is:binary_search&&target_found&&comparisons_lte:4",
        hint: "Choose Step or Run; the middle probes land on 16, then 38, then 23 in 3 comparisons.",
      },
      {
        id: "bs_algo",
        prompt: "Select the binary search algorithm.",
        expectedCondition: "algorithm_is:binary_search",
        hint: "Pick Binary search from the algorithm selector.",
      },
    ],
    predictionCheck: {
      question: "How many comparisons does binary search need to find 23 in the 10-element sorted array?",
      options: ["1", "4", "10", "2"],
      correctIndex: 1,
      explanation: "Binary search checks 16, then 38, then 23: 3 comparisons, which is ≤4.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "Why does binary search require the array to be sorted?",
      options: [
        "Each comparison must tell us which half the target can be in.",
        "Sorting makes the array shorter.",
        "Binary search only checks the first element.",
        "Unsorted arrays have duplicate elements.",
      ],
      correctIndex: 0,
      explanation: "The halving argument depends on all values left of the middle being smaller and right being larger.",
    },
  },
  {
    id: "cs.algo.bubble_sort",
    slug: "bubble-sort-swap-counts",
    title: "Bubble Sort & Swap Counts",
    subject: "cs",
    type: "procedural",
    ageRange: [13, 99],
    description:
      "Trace bubble sort on the fixed 5-element array [5, 1, 4, 2, 8] and reach the sorted array in at most 4 swaps.",
    labId: "algorithms",
    initialLabConfig: {
      algorithm: "bubble_sort",
      array: [5, 1, 4, 2, 8],
      target: 0,
    },
    evidence: [
      "The fixed 5-element array sorts in 4 swaps; one pass is not always enough.",
      "Compare adjacent elements and swap out-of-order pairs until sorted.",
    ],
    misconceptions: [
      "Bubble sort is O(n log n).",
      "One pass always sorts.",
    ],
    assessmentPrompt:
      "Run bubble sort on the fixed array until it is sorted and confirm it takes at most 4 swaps.",
    assessmentCondition: "algorithm_is:bubble_sort&&array_sorted&&swaps_lte:4",
    sampleQuestion: "Why does a single bubble-sort pass fail to sort some arrays?",
    quickChecks: [
      {
        id: "bsort_run",
        prompt: "Run bubble sort on the default array until it is sorted.",
        expectedCondition: "algorithm_is:bubble_sort&&array_sorted&&swaps_lte:4",
        hint: "Choose Run; the fixed array sorts in 4 swaps across two passes.",
      },
      {
        id: "bsort_algo",
        prompt: "Select the bubble sort algorithm.",
        expectedCondition: "algorithm_is:bubble_sort",
        hint: "Pick Bubble sort from the algorithm selector.",
      },
    ],
    predictionCheck: {
      question: "How many adjacent swaps does bubble sort perform on [5, 1, 4, 2, 8]?",
      options: ["2", "4", "10", "6"],
      correctIndex: 1,
      explanation: "The inversions are (5,1), (5,4), (5,2), (4,2): exactly 4 swaps.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "What is the worst-case time complexity of bubble sort?",
      options: ["O(n²)", "O(log n)", "O(V + E)", "O(1)"],
      correctIndex: 0,
      explanation: "Nested loops over adjacent pairs give quadratic worst-case comparisons and swaps.",
    },
  },
  {
    id: "cs.algo.bfs",
    slug: "breadth-first-search",
    title: "Breadth-First Search",
    subject: "cs",
    type: "procedural",
    ageRange: [13, 99],
    description:
      "Run breadth-first search from A toward E on the fixed 5-node graph and reach the target while visiting at most 5 nodes.",
    labId: "algorithms",
    initialLabConfig: {
      algorithm: "bfs",
      start: "A",
      target: "E",
    },
    evidence: [
      "BFS from A reaches E after visiting 5 nodes in fixed neighbour order.",
      "A queue processes nodes in layered discovery order, not depth-first.",
    ],
    misconceptions: [
      "BFS uses a stack.",
      "BFS finds shortest weighted paths.",
    ],
    assessmentPrompt:
      "Run BFS from A to E on the fixed graph and confirm E is found within 5 visited nodes.",
    assessmentCondition: "algorithm_is:bfs&&target_found&&visited_count_lte:5",
    sampleQuestion: "Why does BFS visit nodes in layers rather than diving deep like DFS?",
    quickChecks: [
      {
        id: "bfs_run",
        prompt: "Run BFS from A to E until E is found.",
        expectedCondition: "algorithm_is:bfs&&target_found&&visited_count_lte:5",
        hint: "Choose Run; the queue order is A, B, C, D, E — 5 visits.",
      },
      {
        id: "bfs_algo",
        prompt: "Select the breadth-first search algorithm.",
        expectedCondition: "algorithm_is:bfs",
        hint: "Pick Breadth-first search from the algorithm selector.",
      },
    ],
    predictionCheck: {
      question: "How many nodes does BFS visit from A to find E in the fixed 5-node graph?",
      options: ["3", "5", "8", "2"],
      correctIndex: 1,
      explanation: "BFS dequeues A, B, C, D, then E: 5 visits.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "Which data structure does breadth-first search use to track the frontier?",
      options: ["A queue", "A stack", "A binary heap", "A hash table only"],
      correctIndex: 0,
      explanation: "BFS enqueues neighbours and dequeues in FIFO order, which produces layer-by-layer exploration.",
    },
  },
  {
    id: "cs.sql.filter_sort",
    slug: "sql-filter-and-sort",
    title: "Filter and Sort Rows",
    subject: "cs",
    type: "procedural",
    ageRange: [13, 99],
    description:
      "Write a SELECT query that filters customers to Berlin and orders them by name, without using SELECT *.",
    labId: "sql-query",
    initialLabConfig: {
      initialQuery: "SELECT * FROM customers;",
    },
    evidence: [
      "WHERE city = 'Berlin' keeps 2 customers; ORDER BY name orders them.",
      "Avoid SELECT * and return only the name and city columns.",
    ],
    misconceptions: [
      "ORDER BY filters rows.",
      "WHERE runs after SELECT.",
    ],
    assessmentPrompt:
      "Query the customers in Berlin ordered by name, returning the name and city columns.",
    assessmentCondition: "result_matches_expected&&uses_where&&uses_order_by&&no_select_star",
    sampleQuestion: "Which SQL clause filters rows and which one only sorts the result?",
    quickChecks: [
      {
        id: "sql_filter",
        prompt: "Show Berlin customers ordered by name without SELECT *.",
        expectedCondition: "result_matches_expected&&uses_where&&uses_order_by&&no_select_star",
        hint: "SELECT name, city FROM customers WHERE city = 'Berlin' ORDER BY name;",
      },
      {
        id: "sql_filter_cols",
        prompt: "Return only the columns name and city in that order.",
        expectedCondition: "columns_are:name,city",
        hint: "List the columns explicitly after SELECT.",
      },
    ],
    predictionCheck: {
      question: "How many customers live in Berlin?",
      options: ["1", "2", "4", "3"],
      correctIndex: 1,
      explanation: "Ada and Cy are in Berlin, so WHERE city = 'Berlin' returns 2 rows.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "In a SELECT statement, what is the order of evaluation of WHERE and ORDER BY?",
      options: [
        "WHERE filters rows before ORDER BY sorts them.",
        "ORDER BY filters rows before WHERE sorts them.",
        "They run simultaneously on the raw table.",
        "ORDER BY runs only when WHERE is absent.",
      ],
      correctIndex: 0,
      explanation: "Rows are filtered by WHERE first, and the surviving rows are sorted by ORDER BY.",
    },
  },
  {
    id: "cs.sql.join",
    slug: "sql-three-table-join",
    title: "Join Customers, Orders, Products",
    subject: "cs",
    type: "procedural",
    ageRange: [13, 99],
    description:
      "Join orders to customers and products to list customer and product names for every order, ordered by order id.",
    labId: "sql-query",
    initialLabConfig: {
      initialQuery: "SELECT * FROM orders;",
    },
    evidence: [
      "The three-table join returns 5 order rows with customer and product names.",
      "Join orders.customer_id to customers.id and orders.product_id to products.id.",
    ],
    misconceptions: [
      "JOIN multiplies rows by the number of tables.",
      "Foreign keys are optional for joins.",
    ],
    assessmentPrompt:
      "Write a three-table join that returns (customer name, product name) for each order in order id order.",
    assessmentCondition: "result_matches_expected&&uses_join",
    sampleQuestion: "Why does joining three tables still return 5 rows rather than 5×4×4?",
    quickChecks: [
      {
        id: "sql_join",
        prompt: "Join orders, customers, and products and order by order id.",
        expectedCondition: "result_matches_expected&&uses_join",
        hint: "SELECT c.name, p.name FROM orders o JOIN customers c ON c.id = o.customer_id JOIN products p ON p.id = o.product_id ORDER BY o.id;",
      },
      {
        id: "sql_join_cols",
        prompt: "Return exactly two columns.",
        expectedCondition: "columns_are:name,name",
        hint: "Select c.name and p.name only.",
      },
    ],
    predictionCheck: {
      question: "How many rows does the three-table join return?",
      options: ["5", "10", "20", "4"],
      correctIndex: 0,
      explanation: "Each of the 5 order rows matches exactly one customer and one product via its foreign keys.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "What does the ON clause in a JOIN specify?",
      options: [
        "How rows from the two tables are matched (the join condition).",
        "Which columns to display.",
        "The sort order of the result.",
        "A limit on the number of rows.",
      ],
      correctIndex: 0,
      explanation: "ON links rows by a matching condition such as c.id = o.customer_id.",
    },
  },
  {
    id: "cs.sql.group_having",
    slug: "sql-group-by-and-having",
    title: "Group and Filter Aggregates",
    subject: "cs",
    type: "procedural",
    ageRange: [13, 99],
    description:
      "Group orders by product category, sum quantities, and keep categories with at least 3 units, within at most 3 query runs.",
    labId: "sql-query",
    initialLabConfig: {
      initialQuery: "SELECT category FROM products;",
    },
    evidence: [
      "GROUP BY category with HAVING SUM(quantity) >= 3 keeps electronics (4) and stationery (15).",
      "The grouped totals are electronics 4 and stationery 15; both satisfy the threshold.",
    ],
    misconceptions: [
      "WHERE can filter aggregates.",
      "HAVING runs before GROUP BY.",
    ],
    assessmentPrompt:
      "Return category and total units per category, keeping categories with at least 3 units, within 3 query runs.",
    assessmentCondition: "result_matches_expected&&uses_group_by&&uses_having&&query_count_lte:3",
    sampleQuestion: "Why must HAVING be used instead of WHERE to filter SUM(quantity)?",
    quickChecks: [
      {
        id: "sql_group",
        prompt: "Group by category, sum quantity, and keep totals >= 3.",
        expectedCondition: "result_matches_expected&&uses_group_by&&uses_having&&query_count_lte:3",
        hint: "Join orders to products, GROUP BY p.category, and HAVING SUM(o.quantity) >= 3.",
      },
      {
        id: "sql_group_cols",
        prompt: "Return exactly the columns category and units.",
        expectedCondition: "columns_are:category,units",
        hint: "Select p.category, SUM(o.quantity) AS units.",
      },
    ],
    predictionCheck: {
      question: "How many categories survive HAVING SUM(quantity) >= 3?",
      options: ["2", "4", "5", "1"],
      correctIndex: 0,
      explanation: "electronics sums to 4 and stationery to 15, so both categories are kept.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "Why can't WHERE filter SUM(quantity) in a query with GROUP BY?",
      options: [
        "WHERE filters individual rows before grouping; HAVING filters the aggregated groups after GROUP BY.",
        "WHERE can only filter text columns.",
        "SUM(quantity) is not available in SQL.",
        "WHERE runs after HAVING.",
      ],
      correctIndex: 0,
      explanation: "Aggregates exist only after rows are grouped, so they are filtered with HAVING.",
    },
  },
  {
    id: "gen.reflection.own_words",
    slug: "explain-in-your-own-words",
    title: "Explain It in Your Own Words",
    subject: "general",
    type: "conceptual",
    ageRange: [13, 99],
    description:
      "Write a short reflection that names the idea, gives an example, and states one uncertainty.",
    labId: "general-ink",
    initialLabConfig: {
      reflection: "",
    },
    evidence: [
      "A useful reflection names the idea, an example, and one uncertainty.",
      "Writing 20 or more characters in the reflection area completes the check.",
    ],
    misconceptions: [
      "Copying the definition counts as reflection.",
      "Longer is always better.",
    ],
    assessmentPrompt:
      "Explain the idea in your own words, include one example, and name one thing you are still unsure about.",
    assessmentCondition: "reflection_gte:40",
    sampleQuestion: "What makes an explanation genuinely your own rather than a copied definition?",
    quickChecks: [
      {
        id: "reflection_write",
        prompt: "Write at least 40 characters explaining the idea in your own words.",
        expectedCondition: "reflection_gte:40",
        hint: "Try: 'X works because… For example… I'm still unsure about…'",
      },
      {
        id: "reflection_open",
        prompt: "Start by writing at least 20 characters.",
        expectedCondition: "reflection_written",
        hint: "Draft one sentence first; you can keep refining it.",
      },
    ],
    predictionCheck: {
      question: "Does drafting one sentence before writing a full reflection help?",
      options: ["Yes", "No"],
      correctIndex: 0,
      explanation: "A one-sentence draft forces you to name the main idea before expanding on it.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "Which reflection best demonstrates self-explanation?",
      options: [
        "It names the idea, gives an example, and identifies one uncertainty.",
        "It copies the textbook definition word for word.",
        "It lists every formula in the chapter.",
        "It is the longest paragraph on the page.",
      ],
      correctIndex: 0,
      explanation: "Self-explanation connects the idea to an example and flags what you do not yet understand.",
    },
  },
  {
    id: "gen.annotation.image",
    slug: "annotate-the-main-idea",
    title: "Annotate the Main Idea",
    subject: "general",
    type: "representational",
    ageRange: [13, 99],
    description:
      "Write two observations about the source and one caption sentence that locates the main idea.",
    labId: "general-ink",
    initialLabConfig: {
      reflection: "",
    },
    evidence: [
      "Two observations plus a one-sentence caption locate the main idea in the source.",
      "Write at least 40 characters naming what you see and where the main idea lives.",
    ],
    misconceptions: [
      "Annotations are decorations.",
      "Only the whole source matters.",
    ],
    assessmentPrompt:
      "Annotate the main idea: write two observations and a one-sentence caption that explains where the main idea is.",
    assessmentCondition: "reflection_gte:40",
    sampleQuestion: "What should an annotation point out to be useful later?",
    quickChecks: [
      {
        id: "annotation_notes",
        prompt: "Write at least 40 characters of observations and a caption.",
        expectedCondition: "reflection_gte:40",
        hint: "Observation 1… Observation 2… Caption: the main idea is…",
      },
      {
        id: "annotation_start",
        prompt: "Begin with at least 20 characters.",
        expectedCondition: "reflection_written",
        hint: "Start with what you see in the source.",
      },
    ],
    predictionCheck: {
      question: "Should you locate the main-idea region of the source before annotating it?",
      options: ["Yes", "No"],
      correctIndex: 0,
      explanation: "Finding the main idea first keeps annotations focused on what matters.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "What makes an image annotation useful for review?",
      options: [
        "Two concrete observations plus a one-sentence caption locating the main idea.",
        "A colorful border around the entire image.",
        "Copying the image title into the margin.",
        "Writing more notes than anyone else.",
      ],
      correctIndex: 0,
      explanation: "Specific observations and a caption make the annotation revisitable and checkable.",
    },
  },
  {
    id: "cs.logic.truth_table_full",
    slug: "truth-table-verification",
    title: "Truth Tables: OR, NAND, and Verification",
    subject: "cs",
    type: "conceptual",
    ageRange: [13, 99],
    description:
      "Build a 2-input AND gate, wire it to out, and verify the truth table so only the A=1, B=1 row outputs 1.",
    labId: "digital-logic",
    initialLabConfig: {
      gates: [],
      wires: {},
      inputA: false,
      inputB: false,
    },
    evidence: [
      "AND outputs 1 only for A=1, B=1; the truth table has four rows.",
      "Verify the table after wiring the gate to out.",
    ],
    misconceptions: [
      "A truth table has as many rows as gates.",
      "AND outputs 1 whenever at least one input is 1.",
    ],
    assessmentPrompt:
      "Build an AND gate wired to out and verify the four-row truth table.",
    assessmentCondition: "implements_xor||(gate_count_lte:1&&truth_table_complete&&output_is:0)",
    sampleQuestion: "Why does a 2-input truth table always have 2² = 4 rows?",
    quickChecks: [
      {
        id: "tt_add_and",
        prompt: "Add an AND gate and connect the out wire to it.",
        expectedCondition: "gate_count_lte:1&&output_is:0",
        hint: "Add AND, set the out wire to the gate, and keep A=0, B=0 so out=0.",
      },
      {
        id: "tt_verify",
        prompt: "Verify the truth table.",
        expectedCondition: "truth_table_complete",
        hint: "Press Verify truth table.",
      },
    ],
    predictionCheck: {
      question: "How many rows does a truth table for two boolean inputs have?",
      options: ["4", "2", "8", "3"],
      correctIndex: 0,
      explanation: "Each input has 2 values, so there are 2×2 = 4 input combinations.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "Which input combination makes AND(A, B) output 1?",
      options: ["Only A = 1 and B = 1", "Only A = 1 and B = 0", "Any row with at least one 1", "Only A = 0 and B = 0"],
      correctIndex: 0,
      explanation: "AND is 1 only when both inputs are 1.",
    },
  },
  {
    id: "cs.algo.complexity_tokens",
    slug: "algorithm-complexity-classes",
    title: "Complexity Classes: log n, n², and V+E",
    subject: "cs",
    type: "conceptual",
    ageRange: [14, 99],
    description:
      "Match each algorithm to its worst-case growth class: binary search O(log n), bubble sort O(n²), and BFS O(V+E).",
    labId: "algorithms",
    initialLabConfig: {
      algorithm: "binary_search",
      array: [2, 5, 8, 12, 16, 23, 38, 56, 72, 91],
      target: 23,
    },
    evidence: [
      "The lab reports O(log n) for binary search, O(n²) for bubble sort, and O(V+E) for BFS.",
      "Switch algorithms and read the complexity row in the trace summary.",
    ],
    misconceptions: [
      "Binary search is O(n).",
      "BFS is O(n²) because it checks every pair.",
    ],
    assessmentPrompt:
      "Run binary search to completion so the trace summary confirms the O(log n) complexity class.",
    assessmentCondition: "algorithm_is:binary_search&&complexity_is:log_n&&target_found",
    sampleQuestion: "Why do binary search, bubble sort, and BFS have three different growth classes?",
    quickChecks: [
      {
        id: "cx_binary_run",
        prompt: "Run binary search until the target is found.",
        expectedCondition: "algorithm_is:binary_search&&target_found",
        hint: "Choose Step or Run to find 23.",
      },
      {
        id: "cx_complexity_read",
        prompt: "Confirm binary search reports O(log n).",
        expectedCondition: "algorithm_is:binary_search&&complexity_is:log_n",
        hint: "The Complexity row shows the growth class for the selected algorithm.",
      },
    ],
    predictionCheck: {
      question: "Which complexity class best describes binary search?",
      options: ["O(log n)", "O(n²)", "O(n)", "O(V+E)"],
      correctIndex: 0,
      explanation: "Each comparison halves the remaining range, so the number of probes grows logarithmically.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "Which pair correctly matches algorithm and worst-case complexity?",
      options: [
        "Binary search — O(log n); bubble sort — O(n²); BFS — O(V+E)",
        "Binary search — O(n²); bubble sort — O(log n); BFS — O(V+E)",
        "Binary search — O(V+E); bubble sort — O(n²); BFS — O(log n)",
        "All three are O(log n).",
      ],
      correctIndex: 0,
      explanation: "Halving gives log n; adjacent-pair sorting is quadratic; BFS touches each vertex and edge once.",
    },
  },
  {
    id: "cs.sql.having_vs_where",
    slug: "having-versus-where",
    title: "HAVING vs WHERE",
    subject: "cs",
    type: "conceptual",
    ageRange: [14, 99],
    description:
      "Write a grouped query over the fixed database and run it, keeping only categories whose total quantity is at least 3.",
    labId: "sql-query",
    initialLabConfig: {
      initialQuery: "SELECT category FROM products;",
    },
    evidence: [
      "WHERE filters individual rows before grouping; HAVING filters aggregated groups.",
      "The fixed database has electronics 4 and stationery 15; both pass HAVING SUM(quantity) >= 3.",
    ],
    misconceptions: [
      "WHERE can filter SUM(quantity).",
      "HAVING runs before GROUP BY.",
    ],
    assessmentPrompt:
      "Group products by category with HAVING SUM(quantity) >= 3, returning category and units.",
    assessmentCondition: "uses_group_by&&uses_having&&columns_are:category,units&&row_count_lte:2",
    sampleQuestion: "Why does filtering on SUM(quantity) require HAVING instead of WHERE?",
    quickChecks: [
      {
        id: "hw_group",
        prompt: "Use GROUP BY category with HAVING SUM(quantity) >= 3 and run the query.",
        expectedCondition: "uses_group_by&&uses_having&&query_count_lte:3",
        hint: "SELECT p.category, SUM(o.quantity) AS units FROM orders o JOIN products p ON p.id = o.product_id GROUP BY p.category HAVING SUM(o.quantity) >= 3;",
      },
      {
        id: "hw_result",
        prompt: "Return the two expected categories: electronics and stationery.",
        expectedCondition: "columns_are:category,units&&row_count_lte:2",
        hint: "Select category and SUM(quantity) AS units, then run the grouped query.",
      },
    ],
    predictionCheck: {
      question: "Which clause filters groups after aggregation?",
      options: ["HAVING", "WHERE", "ORDER BY", "JOIN"],
      correctIndex: 0,
      explanation: "HAVING is evaluated after GROUP BY and can reference aggregates such as SUM(quantity).",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "A query needs only product categories whose total ordered units exceed 3. Which clause should filter the totals?",
      options: [
        "HAVING SUM(o.quantity) > 3 after GROUP BY",
        "WHERE o.quantity > 3 before grouping",
        "ORDER BY SUM(o.quantity)",
        "LIMIT 3 on the grouped rows",
      ],
      correctIndex: 0,
      explanation: "The condition applies to each group's aggregate, so it belongs in HAVING.",
    },
  },
  {
    id: "stats.regression.outlier_effect",
    slug: "outliers-and-r-squared",
    title: "Outliers and R²",
    subject: "math",
    type: "procedural",
    ageRange: [14, 99],
    description:
      "Add an outlier to a strong positive regression dataset and watch the least-squares line and R² change.",
    labId: "stats-data",
    initialLabConfig: {
      mode: "regression",
      points: [
        { id: "p1", x: 1, y: 2 },
        { id: "p2", x: 2, y: 4.2 },
        { id: "p3", x: 3, y: 5.9 },
        { id: "p4", x: 4, y: 8.1 },
        { id: "p5", x: 5, y: 10 },
      ],
      nextPointId: 6,
    },
    evidence: [
      "Adding a far point drags the least-squares line and can lower R².",
      "Use Add outlier (or Add point) to place a point far from the trend and compare R² before and after.",
    ],
    misconceptions: [
      "Outliers always improve the fit.",
      "R² ignores outliers.",
    ],
    assessmentPrompt:
      "In Regression mode, add at least one outlier and observe the regression line and R² change.",
    assessmentCondition: "mode_is:regression&&has_outlier",
    sampleQuestion: "Why can a single far-away point change the least-squares slope and R² so much?",
    quickChecks: [
      {
        id: "outlier_add",
        prompt: "Add an outlier to the regression scatter plot.",
        expectedCondition: "mode_is:regression&&has_outlier",
        hint: "Press Add outlier or drag a point far from the trend line.",
      },
      {
        id: "outlier_points",
        prompt: "Keep at least 5 points in Regression mode.",
        expectedCondition: "mode_is:regression&&point_count_gte:5",
        hint: "The default dataset starts with 5 points.",
      },
    ],
    predictionCheck: {
      question: "What happens to R² when a far-away outlier is added to a strong linear trend?",
      options: ["It falls", "It rises", "It stays exactly the same", "It becomes negative"],
      correctIndex: 0,
      explanation: "A far point inflates the residual sum of squares and pulls the line, so R² typically falls.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "Why does an outlier strongly affect the least-squares line?",
      options: [
        "Least squares minimizes squared residuals, so far points get large leverage.",
        "Least squares ignores residuals above the mean.",
        "R² only counts points near the line.",
        "Because the slope is computed from the median.",
      ],
      correctIndex: 0,
      explanation: "Squared errors grow quadratically with distance, so a far point pulls the fitted line toward it.",
    },
  },
  {
    id: "stats.regression.correlation_strength",
    slug: "correlation-strength-and-sign",
    title: "Correlation Strength and Sign",
    subject: "math",
    type: "conceptual",
    ageRange: [14, 99],
    description:
      "Compute the correlation coefficient for a strong linear dataset and inspect its magnitude and sign.",
    labId: "stats-data",
    initialLabConfig: {
      mode: "regression",
      points: [
        { id: "p1", x: 1, y: 6 },
        { id: "p2", x: 2, y: 3 },
        { id: "p3", x: 3, y: 7 },
        { id: "p4", x: 4, y: 4 },
        { id: "p5", x: 5, y: 5 },
      ],
      nextPointId: 6,
    },
    evidence: [
      "r near ±1 indicates a strong linear relationship; the sign gives direction.",
      "The fitted regression readout reports the correlation r and R².",
    ],
    misconceptions: [
      "Correlation proves causation.",
      "r = 0.9 means 90% of points lie on the line.",
    ],
    assessmentPrompt:
      "In Regression mode, build a strong positive linear dataset with correlation r of at least 0.9.",
    assessmentCondition: "mode_is:regression&&correlation_gte:0.9",
    sampleQuestion: "What does r = 0.95 tell you, and what does it not tell you?",
    quickChecks: [
      {
        id: "corr_strong",
        prompt: "Use Regression mode and arrange at least 5 points with r of at least 0.9.",
        expectedCondition: "mode_is:regression&&correlation_gte:0.9",
        hint: "Reset the points or drag them onto a rising line so the correlation approaches +1.",
      },
      {
        id: "corr_points",
        prompt: "Leave at least 5 points in the regression plot.",
        expectedCondition: "mode_is:regression&&point_count_gte:5",
        hint: "Add points until there are at least 5.",
      },
    ],
    predictionCheck: {
      question: "A dataset has correlation r = 0.9. Is that a strong or weak linear relationship?",
      options: ["Strong", "Weak", "No relationship", "Negative relationship"],
      correctIndex: 0,
      explanation: "r = 0.9 is close to +1, so it indicates a strong positive linear relationship.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "Which statement about r = 0.9 is correct?",
      options: [
        "It shows a strong positive linear association, but does not prove causation.",
        "It proves that x causes y.",
        "It means exactly 90% of points lie on the line.",
        "It means the slope is negative.",
      ],
      correctIndex: 0,
      explanation: "Correlation measures linear association strength and direction, not causation.",
    },
  },
  {
    id: "stats.normal.tail_symmetry",
    slug: "normal-left-and-right-tails",
    title: "Left and Right Tails",
    subject: "math",
    type: "representational",
    ageRange: [14, 99],
    description:
      "Set z = 1.96 in Normal mode and compare the left tail P(Z ≤ z) ≈ 0.975 with the right tail ≈ 0.025.",
    labId: "stats-data",
    initialLabConfig: {
      mode: "normal",
      mu: 0,
      sigma: 1,
      z: 0,
    },
    evidence: [
      "At z = 1.96, Φ(z) ≈ 0.975, so the left tail is above 0.9.",
      "Left and right tails complement each other: P(Z ≤ z) + P(Z > z) = 1.",
    ],
    misconceptions: [
      "Left and right tails are equal at positive z.",
      "The total area under the curve is 2.",
    ],
    assessmentPrompt:
      "In Normal mode, set z = 1.96 and confirm the left tail area is at least 0.95.",
    assessmentCondition: "mode_is:normal&&z_near:1.96,0.05&&left_tail_gte:0.95",
    sampleQuestion: "Why is the left tail at z = 1.96 about 0.975 rather than 0.025?",
    quickChecks: [
      {
        id: "tail_set_z",
        prompt: "Set z to 1.96 in Normal mode.",
        expectedCondition: "mode_is:normal&&z_near:1.96,0.05",
        hint: "Drag the z slider to 1.96.",
      },
      {
        id: "tail_left_area",
        prompt: "Confirm the left tail is at least 0.95.",
        expectedCondition: "left_tail_gte:0.95",
        hint: "At z = 1.96 the cumulative area to the left is about 0.975.",
      },
    ],
    predictionCheck: {
      question: "At z = 1.96 on a standard normal curve, is the left tail area above or below 0.9?",
      options: ["Above 0.9", "Below 0.9", "Exactly 0.5", "Exactly 0.025"],
      correctIndex: 0,
      explanation: "Φ(1.96) ≈ 0.975, so the left tail is above 0.9 while the right tail is about 0.025.",
    },
    conceptualCheck: {
      type: "multiple-choice",
      question: "If P(Z ≤ 1.96) ≈ 0.975, what is P(Z > 1.96)?",
      options: ["About 0.025", "About 0.975", "About 0.5", "About 1.95"],
      correctIndex: 0,
      explanation: "The two tails are complementary, so P(Z > 1.96) = 1 − 0.975 = 0.025.",
    },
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
  {
    topicId: "chem.solutions.dilution",
    prerequisiteId: "math.alg.linear_slope",
    strength: "soft",
    reason: "Proportional reasoning about linear relationships supports scaling concentration by volume ratio.",
  },
  {
    topicId: "chem.acids.strong_ph",
    prerequisiteId: "chem.solutions.dilution",
    strength: "hard",
    reason: "Reasoning about concentration changes builds on conserving solute moles during dilution.",
  },
  {
    topicId: "chem.acids.titration",
    prerequisiteId: "chem.acids.strong_ph",
    strength: "hard",
    reason: "Titration curves apply strong acid/base concentration and pH relationships near equivalence.",
  },
  {
    topicId: "phys.optics.thin_lens",
    prerequisiteId: "math.trig.unit_circle",
    strength: "soft",
    reason: "Ray geometry and slope reasoning support tracing principal rays through a thin lens.",
  },
  {
    topicId: "phys.optics.magnifier",
    prerequisiteId: "phys.optics.thin_lens",
    strength: "hard",
    reason: "Understanding virtual images inside the focal point builds directly on thin-lens image formation.",
  },
  {
    topicId: "math.prob.simulation_convergence",
    prerequisiteId: "math.prob.bayes_rare",
    strength: "soft",
    reason: "Simulation compares observed frequencies against the Bayes posterior learned in the rare-disease case.",
  },
  {
    topicId: "math.linalg.shear",
    prerequisiteId: "math.trig.unit_circle",
    strength: "soft",
    reason: "Interpreting columns as moved coordinate vectors builds on reading points in the coordinate plane.",
  },
  {
    topicId: "math.linalg.eigenvalues",
    prerequisiteId: "math.linalg.shear",
    strength: "soft",
    reason: "Eigenvector directions extend the idea of directions that a linear transformation leaves fixed or stretches.",
  },
  {
    topicId: "bio.genetics.punnett_monohybrid",
    prerequisiteId: "math.prob.simulation_convergence",
    strength: "soft",
    reason: "Punnett ratios and deterministic offspring simulation apply probability reasoning about equally likely outcomes.",
  },
  {
    topicId: "bio.genetics.pedigree_recessive",
    prerequisiteId: "bio.genetics.punnett_monohybrid",
    strength: "hard",
    reason: "Pedigree analysis applies monohybrid genotype and phenotype probabilities to a family tree.",
  },
  {
    topicId: "py.lists.copy_method",
    prerequisiteId: "py.vars.aliasing",
    strength: "hard",
    reason: "Seeing .copy() create a distinct object builds directly on understanding variable aliasing.",
  },
  {
    topicId: "py.loops.range_sum",
    prerequisiteId: "py.loops.for_trace",
    strength: "soft",
    reason: "Accumulating a range in a loop extends tracing loop iterations into an accumulated result.",
  },
  {
    topicId: "py.functions.call_frame",
    prerequisiteId: "py.vars.assignment",
    strength: "hard",
    reason: "Following parameter binding in a call frame requires reading variable assignment in the trace.",
  },
  {
    topicId: "math.calc.riemann_sum",
    prerequisiteId: "math.alg.linear_slope",
    strength: "soft",
    reason: "Approximating area under a curve relates to reading slopes and coordinate geometry.",
  },
  {
    topicId: "math.calc.tangent_slope",
    prerequisiteId: "math.alg.linear_slope",
    strength: "hard",
    reason: "The tangent slope is the local slope of a curve, generalizing slope between points.",
  },
  {
    topicId: "math.circle.radius_scaling",
    prerequisiteId: "math.geo.circle_area",
    strength: "soft",
    reason: "Scaling the radius applies the circle area formula πr² to compare areas.",
  },
  {
    topicId: "sci.phys.elastic_collision",
    prerequisiteId: "sci.phys.projectile_arc",
    strength: "soft",
    reason: "Momentum and energy conservation apply motion concepts to interacting bodies.",
  },
  {
    topicId: "sci.phys.inelastic_collision",
    prerequisiteId: "sci.phys.elastic_collision",
    strength: "hard",
    reason: "Perfectly inelastic collisions contrast with elastic conservation by losing kinetic energy.",
  },
  {
    topicId: "sci.phys.oblique_collision_2d",
    prerequisiteId: "sci.phys.elastic_collision",
    strength: "soft",
    reason: "Oblique 2D collisions extend the same normal-component impulse and conservation rules.",
  },
  {
    topicId: "elec.dc.parallel_current",
    prerequisiteId: "elec.dc.ohm_law",
    strength: "hard",
    reason: "Comparing parallel and series equivalent resistance applies Ohm's law to branch networks.",
  },
  {
    topicId: "elec.dc.closed_switch",
    prerequisiteId: "elec.dc.ohm_law",
    strength: "soft",
    reason: "An open switch stops current before Ohm's law applies to the closed circuit.",
  },
  {
    topicId: "elec.logic.half_adder",
    prerequisiteId: "elec.dc.ohm_law",
    strength: "soft",
    reason: "Digital inputs and outputs in the same lab reinforce voltage levels as logic states.",
  },
  {
    topicId: "stats.normal.empirical_rule_68",
    prerequisiteId: "stats.normal.empirical_tail",
    strength: "soft",
    reason: "The empirical rule uses the same standard normal areas as z-score tail probabilities.",
  },
  {
    topicId: "stats.normal.shifted_normal",
    prerequisiteId: "stats.normal.empirical_rule_68",
    strength: "hard",
    reason: "Standardizing a shifted normal distribution builds on the 68–95–99.7 z-score benchmarks.",
  },
  {
    topicId: "stats.regression.least_squares",
    prerequisiteId: "math.alg.linear_slope",
    strength: "hard",
    reason: "Least-squares regression estimates slope and intercept from data points.",
  },
  {
    topicId: "music.triads.major_triad",
    prerequisiteId: "music.intervals.perfect_fifth",
    strength: "soft",
    reason: "A major triad stacks a major third and the perfect fifth already explored by ear.",
  },
  {
    topicId: "music.triads.minor_triad",
    prerequisiteId: "music.triads.major_triad",
    strength: "hard",
    reason: "Hearing the minor triad as a lowered third requires contrasting it with the major triad.",
  },
  {
    topicId: "music.progressions.i_iv_v_i",
    prerequisiteId: "music.triads.major_triad",
    strength: "soft",
    reason: "Roman-numeral progressions are built from triads on the scale degrees of the key.",
  },
  {
    topicId: "econ.markets.demand_increase",
    prerequisiteId: "econ.markets.supply_demand",
    strength: "hard",
    reason: "Shifting demand moves along the existing supply curve to a new equilibrium.",
  },
  {
    topicId: "econ.markets.supply_increase",
    prerequisiteId: "econ.markets.supply_demand",
    strength: "hard",
    reason: "Shifting supply moves along the existing demand curve to a new equilibrium.",
  },
  {
    topicId: "econ.games.prisoners_dilemma",
    prerequisiteId: "econ.markets.supply_demand",
    strength: "soft",
    reason: "Best-response analysis complements equilibrium reasoning in the economics lab.",
  },
  {
    topicId: "chem.acids.strong_base_ph",
    prerequisiteId: "chem.acids.strong_ph",
    strength: "hard",
    reason: "Strong-base pH extends the concentration–logarithm relationship to hydroxide and pOH.",
  },
  {
    topicId: "chem.solutions.dilution_factor_20",
    prerequisiteId: "chem.solutions.dilution",
    strength: "hard",
    reason: "The dilution factor is the volume ratio underlying C1V1 = C2V2.",
  },
  {
    topicId: "chem.titration.equivalence_point",
    prerequisiteId: "chem.acids.titration",
    strength: "hard",
    reason: "Finding equivalence volume extends the titration bench's neutralization stoichiometry.",
  },
  {
    topicId: "phys.optics.concave_virtual",
    prerequisiteId: "phys.optics.thin_lens",
    strength: "hard",
    reason: "Concave-lens virtual images contrast with convex-lens image formation using the same thin-lens equation.",
  },
  {
    topicId: "phys.optics.magnified_real_image",
    prerequisiteId: "phys.optics.thin_lens",
    strength: "hard",
    reason: "Object placement between f and 2f explains when a real image becomes magnified.",
  },
  {
    topicId: "phys.optics.object_at_focus",
    prerequisiteId: "phys.optics.thin_lens",
    strength: "hard",
    reason: "The limiting case do = f probes the thin-lens equation's division by zero.",
  },
  {
    topicId: "math.prob.base_rate_neglect",
    prerequisiteId: "math.prob.bayes_rare",
    strength: "hard",
    reason: "The rare-disease Bayesian update demonstrates base-rate effects directly.",
  },
  {
    topicId: "math.prob.high_specificity",
    prerequisiteId: "math.prob.bayes_rare",
    strength: "hard",
    reason: "Changing false-positive rate isolates the effect of specificity on the Bayes posterior.",
  },
  {
    topicId: "math.prob.simulation_posterior",
    prerequisiteId: "math.prob.simulation_convergence",
    strength: "hard",
    reason: "Observed posterior among positive tests extends seeded trial convergence analysis.",
  },
  {
    topicId: "math.linalg.rotation_90",
    prerequisiteId: "math.linalg.shear",
    strength: "soft",
    reason: "Reading columns as transformed basis vectors applies directly to building a rotation matrix.",
  },
  {
    topicId: "math.linalg.projection_rank1",
    prerequisiteId: "math.linalg.shear",
    strength: "soft",
    reason: "Rank-one projection contrasts with an area-preserving shear through the determinant.",
  },
  {
    topicId: "math.linalg.composition_order",
    prerequisiteId: "math.linalg.shear",
    strength: "hard",
    reason: "Composing a shear with a rotation shows matrix multiplication's order dependence.",
  },
  {
    topicId: "bio.genetics.testcross_heterozygote",
    prerequisiteId: "bio.genetics.punnett_monohybrid",
    strength: "hard",
    reason: "The testcross applies Punnett ratios to diagnosing an unknown genotype.",
  },
  {
    topicId: "bio.genetics.autosomal_dominant_cross",
    prerequisiteId: "bio.genetics.pedigree_recessive",
    strength: "soft",
    reason: "Dominant inheritance contrasts affected genotypes with the recessive model identified in pedigrees.",
  },
  {
    topicId: "bio.genetics.simulated_offspring",
    prerequisiteId: "bio.genetics.punnett_monohybrid",
    strength: "hard",
    reason: "Simulated offspring counts apply the Aa × Aa 1/4 affected probability to a finite seeded sample.",
  },
  {
    topicId: "cs.logic.half_adder",
    prerequisiteId: "cs.logic.xor_gates",
    strength: "hard",
    reason: "A half adder extends the XOR circuit with an AND carry output.",
  },
  {
    topicId: "cs.logic.nand_xor",
    prerequisiteId: "cs.logic.xor_gates",
    strength: "soft",
    reason: "NAND-only XOR rebuilds the same function from a universal gate.",
  },
  {
    topicId: "cs.algo.bubble_sort",
    prerequisiteId: "cs.algo.binary_search",
    strength: "soft",
    reason: "Bubble sort contrasts quadratic sorting with logarithmic binary search.",
  },
  {
    topicId: "cs.algo.bfs",
    prerequisiteId: "cs.algo.binary_search",
    strength: "soft",
    reason: "Graph traversal extends cost-counting traces beyond arrays.",
  },
  {
    topicId: "cs.sql.join",
    prerequisiteId: "cs.sql.filter_sort",
    strength: "hard",
    reason: "A multi-table join builds on filtering and ordering rows in SELECT.",
  },
  {
    topicId: "cs.sql.group_having",
    prerequisiteId: "cs.sql.join",
    strength: "hard",
    reason: "GROUP BY and HAVING aggregate the joined rows.",
  },
  {
    topicId: "cs.logic.truth_table_full",
    prerequisiteId: "cs.logic.half_adder",
    strength: "soft",
    reason: "Truth-table verification extends the half-adder table to single-gate circuits.",
  },
  {
    topicId: "cs.algo.complexity_tokens",
    prerequisiteId: "cs.algo.binary_search",
    strength: "soft",
    reason: "Cost classes are read from the traced binary-search run.",
  },
  {
    topicId: "cs.sql.having_vs_where",
    prerequisiteId: "cs.sql.group_having",
    strength: "soft",
    reason: "HAVING and WHERE contrast builds directly on grouped aggregate filtering.",
  },
  {
    topicId: "stats.regression.outlier_effect",
    prerequisiteId: "stats.regression.least_squares",
    strength: "soft",
    reason: "Outlier leverage modifies the least-squares fit.",
  },
  {
    topicId: "stats.regression.correlation_strength",
    prerequisiteId: "stats.regression.least_squares",
    strength: "soft",
    reason: "Correlation strength is read from the same regression summary.",
  },
  {
    topicId: "stats.normal.tail_symmetry",
    prerequisiteId: "stats.normal.empirical_tail",
    strength: "soft",
    reason: "Complementary tails extend the normal-tail area lesson.",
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
