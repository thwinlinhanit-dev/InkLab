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
];

export const SEED_TOPICS: Topic[] = RAW_TOPICS.map((t) => TopicSchema.parse(t));
export const SEED_DEPENDENCIES: DependencyEdge[] = RAW_EDGES.map((e) => DependencyEdgeSchema.parse(e));

export function getTopicBySlug(slug: string): Topic | undefined {
  return SEED_TOPICS.find((t) => t.slug === slug);
}

export function getTopicById(id: string): Topic | undefined {
  return SEED_TOPICS.find((t) => t.id === id);
}
