# Implementation Plan — Lab Expansion (Maximum Coverage)

**Spec:** [`../specs/2026-12-16-lab-expansion-design.md`](../specs/2026-12-16-lab-expansion-design.md)  
**Research:** [`../../research/2026-12-16-lab-expansion-research.md`](../../research/2026-12-16-lab-expansion-research.md)  
**Target:** 8 labs → 16 labs; 11 → 63 seed topics; one new runtime dependency (`sql.js`, lazy worker for SQL only).

**How to use this plan.** Read the spec first. Execute tasks in order. Every task ends with a verification command; do not start the next task until it passes. If a gate fails twice, stop and report instead of guessing.

**Coverage rule.** This plan implements every research-recommended lab and fills every domain lab. Three topics per new lab and 4–9 topics per existing lab is the ceiling for this cycle; anything beyond that belongs in the Phase 5 backlog.

---

## Preconditions

- [ ] The spec at `docs/superpowers/specs/2026-12-16-lab-expansion-design.md` is the approved version.
- [ ] No application source has been changed for this expansion yet.
- [ ] The repository is not a git repository. Record the baseline with the gates below rather than relying on `git status`.

### P.1 Record baseline (do this first)

- [ ] `npm run typecheck` — must pass.
- [ ] `npm test` — record file/test counts. Expected baseline: 22 files, 184 tests.
- [ ] `npm run build` — record output and largest chunks.
- [ ] Save the three outputs in working notes for comparison.

**Gate:** all three commands pass before any edit.

---

## Phase 0 — Lab contract and conformance

Goal: make a lab a data entry plus one component. Behavior must not change except the DAG label bug fix.

### 0.1 Add definition types

Create `src/labs/definitions/types.ts`.

- [ ] Import **types only** from `../../curriculum/schema.ts`: `LabId`, `QuickCheck`, `Topic`.
- [ ] Declare:

```ts
export interface ConditionVerbDefinition {
  name: string;
  requiresArg: boolean;
  /** Concrete, valid example atom; no placeholders. */
  example: string;
}

export interface LabPromptDefinition {
  config: string;
  verbs: string;
  commands: string;
}

export interface LabDefinition {
  id: LabId;
  name: string;
  shortLabel: string;
  tagline: string;
  subjects: Topic["subject"][];
  supportedActions: string[];
  conditionVerbs: ConditionVerbDefinition[];
  defaultInitialLabConfig: Record<string, unknown>;
  defaultAssessmentCondition: string;
  defaultQuickChecks: QuickCheck[];
  predictionGate: "internal" | "external";
  runtime: "main" | "worker";
  configFields: Record<string, unknown>;
  commandFields: Record<string, unknown>;
  prompt: LabPromptDefinition;
}
```

- [ ] `npm run typecheck`.

### 0.2 Author the current eight definitions

Create one file per lab under `src/labs/definitions/`:

- [ ] `python-trace.ts`
- [ ] `visual-math.ts`
- [ ] `physics-motion.ts`
- [ ] `electronics-circuit.ts`
- [ ] `stats-data.ts`
- [ ] `music-theory.ts`
- [ ] `economics-sim.ts`
- [ ] `general-ink.ts`

Copy each lab's data from exactly one existing source:

| Field | Source |
|---|---|
| `name`, `tagline`, `supportedActions` | `src/labs/registry.ts` |
| `subjects` | subject hint in `GENERATE_TOPIC_SYSTEM_INSTRUCTION` |
| `conditionVerbs[].name` | `src/labs/condition-catalog.ts` |
| `conditionVerbs[].requiresArg` | the set inside `validateConditionForLab` |
| `defaultInitialLabConfig`, `defaultAssessmentCondition`, `defaultQuickChecks` | `getMarbleLabDefaults` in `src/curriculum/marble-adapter.ts` |
| `configFields` | `initialLabConfig.properties` in `src/ai/prompts/generate-topic.ts` |
| `commandFields` | `labCommand.payload.properties` in `src/ai/prompts/explain-beats.ts` |
| `prompt.config`, `prompt.verbs` | the numbered lab section in `GENERATE_TOPIC_SYSTEM_INSTRUCTION` |
| `prompt.commands` | the per-lab line in `EXPLAIN_SYSTEM_INSTRUCTION` |
| `shortLabel` | `labShortLabel` in `src/pages/KnowledgeTreePage.tsx` |

- [ ] All eight use `runtime: "main"`.
- [ ] `python-trace` uses `predictionGate: "internal"`; the other seven use `"external"`.
- [ ] Write one concrete, valid `example` per verb; each must pass `validateConditionForLab`.
- [ ] `npm run typecheck` after every two files.

### 0.3 Add the aggregator

Create `src/labs/definitions/index.ts`.

- [ ] Export `LAB_DEFINITIONS: Record<LabId, LabDefinition>` from the eight files.
- [ ] Export `ALL_LAB_DEFINITIONS: LabDefinition[]` in `LAB_IDS` order.
- [ ] Do not import React, the registry, or any browser module.

- [ ] `npm run typecheck` — the exhaustive record forces every current ID to exist.

### 0.4 Rewire the registry

Edit `src/labs/registry.ts`.

- [ ] Keep `LabController`, `LabStateSnapshot`, and `LabMetadata` unchanged.
- [ ] Derive `ALL_LAB_IDS` first, then `LAB_METADATA`. Do not reference `ALL_LAB_IDS` before its declaration (the module would throw a temporal-dead-zone error at load):

```ts
export const ALL_LAB_IDS: LabId[] = ALL_LAB_DEFINITIONS.map((def) => def.id);

export const LAB_METADATA: Record<LabId, LabMetadata> = Object.fromEntries(
  ALL_LAB_DEFINITIONS.map((def) => [
    def.id,
    { id: def.id, name: def.name, tagline: def.tagline, supportedActions: def.supportedActions },
  ]),
) as Record<LabId, LabMetadata>;
```
- [ ] `npm run typecheck`.
- [ ] `npx vitest run tests/labs/new-labs.test.ts`.

### 0.5 Rewire the condition catalog

Edit `src/labs/condition-catalog.ts`.

- [ ] Build `LAB_CONDITION_VERBS` from `LAB_DEFINITIONS[id].conditionVerbs.map((v) => v.name)`.
- [ ] Hoist the required-argument set to module scope from `conditionVerbs.filter((v) => v.requiresArg)`.
- [ ] Delete the inline set inside `validateConditionForLab`.
- [ ] Keep the splitter, getter, validator, and known-check signatures unchanged.
- [ ] `npm run typecheck`.
- [ ] `npx vitest run tests/labs tests/ai/prompt-eval.test.ts`.

### 0.6 Lazy-load lab components

Create `src/labs/lab-components.tsx`.

- [ ] Define:

```tsx
export interface LabCommonProps {
  ref?: Ref<LabController>;
  topic: Topic;
  onStateChange?: (snapshot: LabStateSnapshot) => void;
  onAskWhyLine?: (question: string) => void;
}
```

- [ ] Export `LAB_COMPONENTS: Record<LabId, ComponentType<LabCommonProps>>` with one `lazy(() => import(...))` per current lab.
- [ ] Keep this module browser-only.

Edit `src/pages/LearnWorkspacePage.tsx`.

- [ ] Remove the eight static lab imports.
- [ ] Import `Suspense` and `LAB_COMPONENTS`.
- [ ] Replace the `renderLab` switch:

```tsx
const Lab = LAB_COMPONENTS[topic.labId];
return (
  <Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading lab…</div>}>
    <Lab {...common} onAskWhyLine={handleAskWhyLine} />
  </Suspense>
);
```

- [ ] If `ref` through `lazy` fails typecheck, add a tiny `forwardRef` adapter; do not restore the switch.
- [ ] `npm run typecheck`.
- [ ] `npm test`.
- [ ] `npm run build` — lab chunks split.
- [ ] Manual smoke: all eight labs load; python-trace "Why this line?" works.

### 0.7 Derive the generate-topic prompt

Edit `src/ai/prompts/generate-topic.ts`.

- [ ] Merge `initialLabConfig.properties` from every definition's `configFields` into the single flat object Gemini's response schema requires.
- [ ] Collision strategy: merge by field name only when every definition declares the same JSON `type`; otherwise keep the first and let the manifest test fail with the offending field. Do **not** build a discriminated union or per-lab `oneOf`; the generation schema is a single object and per-lab meaning comes from `prompt.config`.
- [ ] Add `validateConfigForLab(labId, config)`: reject unknown keys, wrong primitive types, and values outside an `enum` when `configFields` declares one. Call it after parsing the model response and before constructing the `Topic`.
- [ ] Build the numbered lab sections from `ALL_LAB_DEFINITIONS`, using `prompt.config` and `prompt.verbs`.
- [ ] Keep `{existingTopicIds}`, the rules paragraph, and the conceptual-check requirement.
- [ ] `npm run typecheck`.
- [ ] `npx vitest run tests/ai/prompt-eval.test.ts`.

### 0.8 Derive the explain-beats prompt

Edit `src/ai/prompts/explain-beats.ts`.

- [ ] Merge `labCommand.payload.properties` from every definition's `commandFields` with the same same-type-only collision rule as `initialLabConfig`.
- [ ] Add `validateLabCommandForLab(labId, action, payload)`: the action must be in `supportedActions`; payload keys must exist in `commandFields`; primitive types must match.
- [ ] Build the per-lab command lines from `prompt.commands`.
- [ ] Keep `BEAT_TIMELINE_JSON_SCHEMA` and `EXPLAIN_SYSTEM_INSTRUCTION` exported.
- [ ] `npm run typecheck`.
- [ ] `npx vitest run tests/ai/prompt-eval.test.ts`.

### 0.9 Rewire Marble defaults and UI labels

Edit `src/curriculum/marble-adapter.ts`.

- [ ] Replace the `getMarbleLabDefaults` switch with a lookup of `defaultInitialLabConfig`, `defaultAssessmentCondition`, and `defaultQuickChecks`.
- [ ] Leave subject mapping unchanged in this phase.

Edit `src/pages/KnowledgeTreePage.tsx`.

- [ ] Delete `labShortLabel`; use `LAB_DEFINITIONS[labId].shortLabel`.
- [ ] Relabel subject tabs: All, Python, Math, Science, CS, General.

Edit `src/components/KnowledgeDagGraph.tsx`.

- [ ] Replace the `python-trace → Python`, `visual-math → Math`, else `Physics` ternary with `LAB_DEFINITIONS[node.topic.labId].shortLabel`.

- [ ] `npm run typecheck`.
- [ ] `npx vitest run tests/curriculum/marble-adapter.test.ts`.
- [ ] Manual smoke: tree and DAG labels no longer say "Physics" for non-physics labs.

### 0.10 Add the shared prediction gate

Create `src/components/PredictionGate.tsx`.

- [ ] Props: `check?: PredictionCheck`, `children: ReactNode`.
- [ ] Render children directly when `check` is undefined.
- [ ] Use a `<fieldset>` with `<legend>` and native radio inputs.
- [ ] Keep the lab hidden until an answer is submitted.
- [ ] Show correct/incorrect feedback and the explanation in `aria-live="polite"`, then reveal the lab.
- [ ] Keep the answer ephemeral.
- [ ] Reset the gate state when the topic changes (key the gate by `topic.id` in the workspace, or add a `useEffect`). Otherwise the previous topic's answer leaks into the next lab session.
- [ ] Wire it in `renderLab` only when `LAB_DEFINITIONS[topic.labId].predictionGate === "external"`.
- [ ] `npm run typecheck`.
- [ ] Manual smoke with a temporary `predictionCheck` topic; remove it afterwards.

### 0.11 Conformance tests

Create `tests/labs/manifest.test.ts`.

- [ ] Every current `LabId` has exactly one definition; count equals `LAB_IDS.length`.
- [ ] `shortLabel` values are unique and non-empty.
- [ ] Each definition has at least one `supportedAction` and no duplicates.
- [ ] Every verb has `requiresArg`, a concrete `example`, and the example passes `validateConditionForLab(def.id, example)`.
- [ ] Every default assessment and default quick check validates.
- [ ] `GEN_DEFINITION_SCHEMA` field collisions: before merging `configFields` and `commandFields`, assert that any repeated property name has the same JSON `type` in every definition. Fail the manifest test with the offending field otherwise.
- [ ] `validateConfigForLab` accepts every lab's `defaultInitialLabConfig` and rejects an unknown key.
- [ ] `validateLabCommandForLab` accepts each action listed in `prompt.commands`.
- [ ] `GENERATE_TOPIC_SYSTEM_INSTRUCTION` contains every lab ID and every verb.
- [ ] Every quoted action in `prompt.commands` exists in `supportedActions`.
- [ ] `EXPLAIN_SYSTEM_INSTRUCTION` contains every lab ID.
- [ ] Every definition declares `runtime` and `predictionGate`.
- [ ] Every `runtime: "worker"` lab is present in the lazy component map, and its worker entry imports no React.

Edit `tests/firestore.rules.test.ts`.

- [ ] Import `LAB_IDS`; replace the hardcoded eight-ID array with a loop.
- [ ] `npx vitest run tests/labs/manifest.test.ts tests/firestore.rules.test.ts`.

### 0.12 Phase 0 verification

- [ ] `npm run typecheck`.
- [ ] `npm test` — record the new count.
- [ ] `npm run build` — lab chunks split; record output.
- [ ] Manual smoke: all eight labs, tree/DAG labels, prediction gate, no console errors.

**Phase 0 exit:** 8 labs, 11 topics, all prior tests green, no new dependency.

---

## Phase 1 — Fill the existing eight labs

Goal: 39 topics before any new lab. Add 28 topics with real conditions, prediction checks, and DAG edges.

### 1.0 Topic authoring rules (apply to every phase)

- [ ] Conditions use only verbs from the target lab, with `value,tolerance` for `_near` verbs.
- [ ] Every new topic that lists a prediction in Appendix E or F gets a `predictionCheck` with the listed options and correct index. `python-trace` uses its internal prediction card; every other lab uses the shared external gate.
- [ ] Use only one level of `&&` / `||`; do not add parentheses. Every existing evaluator splits on `&&` first and then `||`.
- [ ] Every new topic gets 1–2 quick checks. The seed lines below list one per topic; add a second only when it observes a different concept.
- [ ] The initial lab config must not satisfy the assessment condition. The learner must take at least one meaningful action (move a slider, switch a mode, add a point, run the code, fill the square, build the circuit). This matters most when a lab derives a value directly from config: current, determinant, posterior, image distance, collision type, and Nash cells all evaluate at load.
- [ ] Every `initialLabConfig` key must exist in that lab's `configFields`; no unknown keys.
- [ ] Quick checks may be true at load only when they describe a baseline observation. The assessment may not.
- [ ] Every seed gets a reachability test that builds state from `initialLabConfig`, asserts the assessment is **false**, applies the intended actions, then asserts it is **true**. Apply actions either through exported pure helpers or by constructing the next state with the same fields the component writes; the test proves the condition is reachable, not that the component renders. Use the exact action values listed with each seed so the test is reproducible.
- [ ] Export a `createInitial<Lab>State(cfg)` factory from each lab's logic module (or reuse an existing one) so the component and tests construct state identically. For `visual-math` and `physics-motion`, move the component-local initializer into the logic module during Phase 1.

### 1.1 Python Trace — add 4 topics

Add to `src/curriculum/seed/topics.ts`:

- [ ] `py.functions.call_stack` — function call creates a frame.
  - Code:

```python
def add(a, b):
    total = a + b
    return total

x = add(2, 3)
print(x)
```

  - Assessment: `frame_depth_gte:2&&var_equals:total=5`
  - Quick check: `stdout_contains:5`
  - Prediction: "Inside `add`, how many frames are on the stack: 1, 2, or 3?"
- [ ] `py.dicts.aliasing` — two names, one dict.
  - Code:

```python
a = {"x": 1}
b = a
b["x"] = 2
print(a["x"])
```

  - Assessment: `aliased_same_heap:a,b&&stdout_contains:2`
  - Quick check: `var_equals:b={"x":2}`
  - Prediction: "After `b[\"x\"] = 2`, what does `a[\"x\"]` print: 1 or 2?"
- [ ] `py.recursion.stack` — recursive frames.
  - Code:

```python
def fact(n):
    if n <= 1:
        return 1
    return n * fact(n - 1)

print(fact(5))
```

  - Assessment: `frame_depth_gte:3`
  - Quick check: `stdout_contains:120`
  - Prediction: "How many `fact` frames exist at the deepest point for `fact(5)`: 2, 3, or 5?"
- [ ] `py.mutation.append` — mutation through an alias.
  - Code:

```python
x = []
y = x
y.append(1)
x.append(2)
print(x)
```

  - Assessment: `aliased_same_heap:x,y&&var_len:x=2`
  - Quick check: `stdout_contains:[1, 2]`
  - Prediction: "After both appends, how many items does `x` have: 0, 1, or 2?"

- [ ] Add one reachability test per topic using `evaluatePythonCondition` and a constructed trace step.
- [ ] `npx vitest run tests/labs`.

### 1.2 Visual Math — add 3 topics

- [ ] `math.calc.riemann_sums`
  - Config: `{ mode: "calculus", curveA: 1, pointX: 1, rectangles: 8 }`
  - Assessment: `mode_is:calculus&&rectangles_gte:24&&integral_error_lte:0.5`
  - Quick check: `rectangles_gte:16`
  - Prediction: "Doubling the rectangles: does the error halve, stay the same, or double?"
- [ ] `math.calc.derivative_tangent`
  - Config: `{ mode: "calculus", curveA: 1, pointX: 0.5, rectangles: 8 }`
  - Assessment: `mode_is:calculus&&tangent_slope_gte:2&&tangent_slope_lte:4`
  - Quick check: `tangent_slope_gte:2`
  - Prediction: "At x = 1.5 on y = x², is the tangent slope 1.5, 3, or 4.5?"
  - Starts at slope 1, so the learner must move the point to 1.5 (slope 3).
- [ ] `math.calc.stretch_derivative`
  - Config: `{ mode: "calculus", curveA: 1, pointX: 1.5, rectangles: 8 }`
  - Assessment: `mode_is:calculus&&curve_a_gte:2&&tangent_slope_gte:5`
  - Quick check: `curve_a_gte:2`
  - Prediction: "Doubling `f(x) = x²` to `f(x) = 2x²`: does the slope at `x = 1.5` stay 3 or double to 6?"
  - Starts at slope 3; the learner raises `curveA` to 2.
  - Why this replaces "sector area": the existing `math.geo.circle_area` topic already owns the circle-slice limit, so a second slice topic would duplicate it. Vertical stretch and its derivative is a genuinely new concept and uses existing verbs.

- [ ] Add reachability tests for each condition.
- [ ] Export `createInitialVisualMathState(cfg)` from `math-conditions.ts`, replace the component-local `createInitialState`, and use the factory in tests.
- [ ] Assert each seed's initial config does **not** satisfy its assessment.
- [ ] `npx vitest run tests/labs`.

### 1.3 Physics Motion — add 3 topics

- [ ] `sci.phys.collisions`
  - Config: `{ mode: "collisions", restitution: 0.5, m1: 2, m2: 2 }`
  - Assessment: `mode_is:collisions&&elastic_collision&&kinetic_energy_conserved`
  - Quick check: `restitution_gte:0.9`
  - Prediction: "Equal masses, perfectly elastic: do the velocities swap or both become zero?"
  - Starts at `e = 0.5` (inelastic), so the assessment is false until the learner raises restitution to 1. `elastic_collision` reads restitution directly, not a run flag.
- [ ] `sci.phys.collision_energy_loss`
  - Config: `{ mode: "collisions", restitution: 1, m1: 2, m2: 2 }`
  - Assessment: `mode_is:collisions&&inelastic_collision&&kinetic_loss_gte:1`
  - Quick check: `restitution_lte:0.1`
  - Prediction: "Perfectly inelastic (`e = 0`): is kinetic energy conserved or reduced?"
  - Starts elastic (zero loss); the learner lowers restitution to 0.
- [ ] `sci.phys.wave_phase`
  - Config: `{ mode: "waves", freq1: 1, freq2: 1, phaseDeg: 0 }`
  - Assessment: `mode_is:waves&&phase_near:180,10&&time_gt:0.5`
  - Quick check: `phase_near:180,10`
  - Prediction: "Two identical waves 180° out of phase: do they add or cancel?"
  - Starts in phase; the learner shifts phase to 180° and runs the clock.

- [ ] Add reachability tests for each condition.
- [ ] Export `createInitialPhysicsState(cfg)` from `physics-conditions.ts`, replace the component-local initializer, and use the factory in tests. Defaults must match the current component, including `u1 = 4`, `u2 = -1`, `simTime = 0.4`.
- [ ] Assert each seed's initial config does **not** satisfy its assessment; switch restitution to make the collision conditions true.
- [ ] `npx vitest run tests/labs`.

### 1.4 Electronics — add 4 topics

- [ ] `sci.elec.series_parallel`
  - Config: `{ mode: "dc", voltage: 12, r1: 30, r2: 30, r3: 30, topology: "series", switchClosed: true }`
  - Assessment: `mode_is:dc&&topology_is:parallel&&current_near:0.8,0.05`
  - Quick check: `topology_is:series`
  - Prediction: "Two 30 Ω resistors in parallel: is the equivalent resistance 15 Ω, 30 Ω, or 60 Ω?"
  - Verified: parallel 30‖30 = 15 Ω; 12 V / 15 Ω = 0.8 A. Starts in series (60 Ω, 0.2 A), so the learner must switch topology.
- [ ] `sci.elec.logic_gates`
  - Config: `{ mode: "logic", gate: "AND", inputA: true, inputB: true }`
  - Assessment: `mode_is:logic&&gate_is:XOR&&truth_table_rows_gte:4&&output_is:0`
  - Quick check: `output_is:0`
  - Prediction: "XOR with inputs 1 and 1: is the output 0 or 1?"
  - Starts on AND (output 1, zero verified rows); the learner selects XOR and verifies all four rows.
- [ ] `sci.elec.series_current`
  - Config: `{ mode: "dc", voltage: 9, r1: 10, r2: 20, r3: 30, topology: "series", switchClosed: true }`
  - Assessment: `mode_is:dc&&topology_is:series&&resistance_gte:55&&current_near:0.15,0.02`
  - Quick check: `resistance_lte:40`
  - Prediction: "Two 30 Ω resistors in series: is the equivalent resistance 15 Ω, 30 Ω, or 60 Ω?"
  - Why not "voltage divider": the lab exposes only source voltage and total current, not the voltage across `r2`, so a divider mastery claim would be unverifiable. Use the series resistance/current concept the lab can actually check. If a divider topic is wanted later, add an `r2_voltage_near` verb first.
  - Starts at 30 Ω (0.3 A); the learner sets both resistors to 30 Ω.
- [ ] `sci.elec.half_adder`
  - Config: `{ mode: "logic", gate: "HALF_ADDER", inputA: false, inputB: false }`
  - Assessment: `mode_is:logic&&gate_is:HALF_ADDER&&input_a_is:1&&input_b_is:1&&sum_is:0&&carry_is:1`
  - Quick check: `sum_is:0&&carry_is:0`
  - Prediction: "1 + 1 in a half adder: sum 0 carry 1, or sum 1 carry 1?"
  - Starts at 0 + 0. A half adder cannot produce sum 1 **and** carry 1 at the same time; the assessment checks the 1 + 1 row explicitly.

- [ ] Add reachability tests for each condition.
- [ ] `npx vitest run tests/labs`.

### 1.5 Statistics — add 4 topics

- [ ] `math.stats.z_tail`
  - Config: `{ mode: "normal", mu: 0, sigma: 1, z: 1 }`
  - Assessment: `mode_is:normal&&z_gte:1.96&&right_tail_lte:0.05`
  - Quick check: `z_near:1.96,0.05`
  - Prediction: "At z = 1.96, is the right-tail probability closest to 0.05, 0.32, or 0.95?"
- [ ] `math.stats.regression_outlier`
  - Config: `{ mode: "regression" }` plus default clean points.
  - Assessment: `mode_is:regression&&has_outlier&&r2_lte:0.8`
  - Quick check: `r2_gte:0.9` before the outlier
  - Prediction: "Will one far outlier raise or lower R²?"
  - Action: click "Add outlier" (adds `{ x: 9, y: 2 }`); R² drops from ≈0.996 to 0 and `has_outlier` becomes true.
- [ ] `math.stats.correlation_strength`
  - Config: `{ mode: "regression", points: [ {x:1,y:5},{x:2,y:5.2},{x:3,y:4.8},{x:4,y:5.1},{x:5,y:5} ] }`
  - Assessment: `mode_is:regression&&correlation_gte:0.8&&point_count_gte:5`
  - Quick check: `correlation_lte:0.3` before replacing the points
  - Prediction: "A correlation of 0.9: strong or weak?"
  - The flat preset does not satisfy the assessment; click the "Strong positive" preset (r ≈ 0.999, R² ≈ 0.999) to pass.
- [ ] `math.stats.tail_symmetry`
  - Config: `{ mode: "normal", mu: 0, sigma: 1, z: 0 }`
  - Assessment: `mode_is:normal&&z_near:1.96,0.05&&left_tail_gte:0.9`
  - Quick check: `right_tail_lte:0.1`
  - Prediction: "At z = 1.96, is the left-tail probability above or below 0.9?"

- [ ] Add reachability tests for each condition.
- [ ] `npx vitest run tests/labs`.

### 1.6 Music Theory — add 4 topics

- [ ] `math.music.intervals`
  - Config: `{ selectedNote: "C4", selectedKey: "C" }`
  - Assessment: `interval_semitones:7`
  - Quick check: `interval_near:4,0.5`
  - Prediction: "A perfect fifth is 5, 7, or 12 semitones?"
  - Action: click the Perfect 5th interval button (7 semitones).
- [ ] `math.music.progressions`
  - Config: `{ selectedNote: "C4", selectedKey: "C" }`
  - Assessment: `progression_length_gte:4&&progression_contains_degree:5`
  - Quick check: `progression_key_is:C`
  - Prediction: "In C major, which chord is the dominant: C, F, or G?"
  - Action: click the I–IV–V–I progression button (degrees 1, 4, 5, 1).
- [ ] `math.music.triads`
  - Config: `{ selectedNote: "C4", selectedKey: "C" }`
  - Assessment: `triad_quality:major&&triad_root_is:C`
  - Quick check: `triad_quality:minor`
  - Prediction: "C–E–G is a major or minor triad?"
  - Action: click the Major triad button (C–E–G).
- [ ] `math.music.circle_of_fifths`
  - Config: `{ selectedNote: "C4", selectedKey: "C" }`
  - Assessment: `key_is:G&&progression_key_is:G&&progression_contains_degree:5`
  - Quick check: `key_is:F`
  - Prediction: "One step clockwise from C on the circle of fifths: G or F?"
  - Note: `key_is:G` alone is a one-click condition; pair it with a progression in G so the learner applies the key.
  - Action: select G on the circle, then click the I–IV–V–I progression button (degrees 1, 4, 5, 1).

- [ ] Add reachability tests for each condition.
- [ ] `npx vitest run tests/labs`.

### 1.7 Economics — add 4 topics

- [ ] Extend `evaluateEconomicsCondition` in `src/labs/economics-sim/economics-logic.ts` with `consumer_surplus_lte`, `producer_surplus_lte`, and `total_surplus_lte` (same comparison shape as the existing `_gte` verbs).
- [ ] Add the three verbs to the `economics-sim` definition's `conditionVerbs` with `requiresArg: true`; the manifest-derived catalog and prompt then pick them up automatically.
- [ ] Add true/false vectors to `tests/labs/new-labs.test.ts`.

- [ ] `econ.supply_demand`
  - Config: `{ mode: "supply-demand", demandShift: 0, supplyShift: 0 }`
  - Assessment: `mode_is:supply-demand&&demand_shift_gte:10&&price_gte:24&&quantity_gte:80`
  - Quick check: `demand_shift_gte:5`
  - Prediction: "A rightward demand shift: does equilibrium price rise or fall?"
  - Default equilibrium is price 22, quantity 76; the learner shifts demand to 10.
- [ ] `econ.nash_equilibrium`
  - Config: `{ mode: "game-theory", rowSilentColSilent: 5, colSilentColSilent: 5 }` (other payoffs default)
  - Assessment: `mode_is:game-theory&&nash_count_is:1&&nash_cell_is:1,1&&row_defect_strictly_dominant&&col_defect_strictly_dominant`
  - Quick check: `nash_count_is:2`
  - Prediction: "In a prisoner's dilemma, is mutual silence or mutual confession the Nash equilibrium?"
  - With cooperate–cooperate at 5 the game has two Nash cells and neither defect strategy is strictly dominant. Lowering both cooperate–cooperate payoffs to 3 produces the prisoner's dilemma.
- [ ] `econ.consumer_surplus`
  - Config: `{ mode: "supply-demand", demandShift: 0, supplyShift: 0 }`
  - Assessment: `mode_is:supply-demand&&supply_shift_lte:-10&&consumer_surplus_lte:1200`
  - Quick check: `consumer_surplus_gte:1400`
  - Prediction: "A higher equilibrium price: does consumer surplus rise or fall?"
  - Default price 22 gives surplus 1444. Shifting supply left to −20 raises price to 26 and cuts surplus to 1156.
- [ ] `econ.dominant_strategy`
  - Config: `{ mode: "game-theory", rowSilentColSilent: 5 }` (other payoffs default)
  - Assessment: `mode_is:game-theory&&row_defect_strictly_dominant&&col_defect_strictly_dominant`
  - Quick check: `col_defect_strictly_dominant`
  - Prediction: "If defecting is better no matter what the other player does, is it dominant?"
  - The column player already has a strictly dominant defect; the learner lowers the row cooperate–cooperate payoff to 3 to give the row player one too.
  - Argument order: `row_best_response_is` takes **`col,row`** and `col_best_response_is` takes **`row,col`** (see `economics-logic.ts`). Do not assume row-first ordering in tests or generated conditions.

- [ ] Add reachability tests for each condition.
- [ ] `npx vitest run tests/labs`.

### 1.8 General Ink — add 2 topics (with one small lab fix)

`annotations` is currently config-only: `GeneralInkLab` has no control that increments it, so `annotations_gte` is unreachable. Fix the lab before adding the annotation topic.

- [ ] Extend `GeneralInkState` handling in `src/labs/general-ink/GeneralInkLab.tsx`:
  - Add an "Add observation" button that increments `annotations` (cap 20).
  - Add a "Remove observation" button and a "Reset observations" button.
  - Render the current count as text (not color-only), and change the textarea label/placeholder to say "Reflection or observations" so the note can hold the observations and the caption.
  - Handle `executeCommand("add_annotation")` by incrementing `annotations`; handle `"clear_annotations"` by resetting to 0.
  - Export `createInitialGeneralInkState(cfg)` and use it in the component and tests.
- [ ] Add `"add_annotation"` and `"clear_annotations"` to the `general-ink` `supportedActions` in its definition and to the `general-ink` command line in `explain-beats.ts` (`"add_annotation" {}`, `"clear_annotations" {}`).
- [ ] Keep `restore_snapshot` and `set_reflection` behavior unchanged.

Topics:

- [ ] `gen.reflection.own_words`
  - Config: `{ reflection: "" }`
  - Assessment: `reflection_gte:80`
  - Quick check: `reflection_written`
  - Prediction: "Can you explain the idea in one sentence before writing the full reflection?"
- [ ] `gen.annotation.image`
  - Config: `{ reflection: "", annotations: 0 }`
  - Assessment: `annotations_gte:2&&reflection_written`
  - Quick check: `annotations_gte:1`
  - Prediction: "Which part of the image carries the main idea?"
  - The topic prompt asks the learner to add two observations to the note and write a one-sentence caption; the lab now provides the count control, and the reflection field holds the observations and caption.

- [ ] Add reachability tests: construct state `{ reflection: "x".repeat(80), annotations: 0 }` and assert `reflection_gte:80`; then increment to 2 and assert `annotations_gte:2&&reflection_written`.
- [ ] `npx vitest run tests/labs`.

### 1.9 Phase 1 DAG edges

Add these edges with a one-sentence reason each. No cycles.

- [ ] `py.functions.call_stack` ← `py.vars.assignment` (hard)
- [ ] `py.recursion.stack` ← `py.functions.call_stack` (hard)
- [ ] `py.dicts.aliasing` ← `py.lists.slicing` (hard)
- [ ] `py.mutation.append` ← `py.vars.aliasing` (soft)
- [ ] `math.calc.riemann_sums` ← `math.trig.unit_circle` (soft)
- [ ] `math.calc.derivative_tangent` ← `math.calc.riemann_sums` (soft)
- [ ] `math.calc.stretch_derivative` ← `math.calc.derivative_tangent` (hard)
- [ ] `sci.phys.collisions` ← `sci.phys.projectile_arc` (soft)
- [ ] `sci.phys.collision_energy_loss` ← `sci.phys.collisions` (hard)
- [ ] `sci.phys.wave_phase` ← `sci.phys.wave_interference` (soft)
- [ ] `sci.elec.logic_gates` ← `sci.elec.series_parallel` (soft)
- [ ] `sci.elec.series_current` ← `sci.elec.series_parallel` (hard)
- [ ] `sci.elec.half_adder` ← `sci.elec.logic_gates` (hard)
- [ ] `math.stats.z_tail` ← `math.geo.circle_area` (soft)
- [ ] `math.stats.tail_symmetry` ← `math.stats.z_tail` (hard)
- [ ] `math.stats.regression_outlier` ← `math.stats.z_tail` (soft)
- [ ] `math.stats.correlation_strength` ← `math.stats.regression_outlier` (soft)
- [ ] `math.music.intervals` ← `math.trig.unit_circle` (soft)
- [ ] `math.music.progressions` ← `math.music.intervals` (hard)
- [ ] `math.music.triads` ← `math.music.intervals` (hard)
- [ ] `math.music.circle_of_fifths` ← `math.music.triads` (soft)
- [ ] `econ.consumer_surplus` ← `econ.supply_demand` (hard)
- [ ] `econ.nash_equilibrium` ← `econ.supply_demand` (soft)
- [ ] `econ.dominant_strategy` ← `econ.nash_equilibrium` (hard)
- [ ] `gen.annotation.image` ← `gen.reflection.own_words` (soft)

### 1.10 Phase 1 verification

- [ ] Add `predictionCheck` to every new topic that lists a prediction (all 28 Phase 1 seeds); keep the options to 2–4 with one correct index.
- [ ] Add one `predictionCheck` to two existing topics that lack one (for example `py.vars.aliasing` and `sci.phys.pendulum_energy`).
- [ ] Keep every prediction to 2–4 options with one correct index and an optional short explanation.
- [ ] Every new topic gets: `title`, `slug`, `subject`, `type`, `ageRange`, `description`, two `evidence` bullets, two `misconceptions`, `assessmentPrompt`, a reachable `assessmentCondition`, 1–2 `quickChecks`, `sampleQuestion`, a multiple-choice `conceptualCheck`, and `predictionCheck` where listed.
- [ ] Update `tests/curriculum/dag.test.ts`: topic count is 39; zero cycles.
- [ ] Create `tests/curriculum/seed-conditions.test.ts`: for every Phase 1 seed, build the initial state through the lab's exported factory, assert the assessment is **false**, apply the documented actions, and assert it is **true**.
- [ ] Update fixtures that assume 11 topics.
- [ ] `npm run typecheck`.
- [ ] `npm test`.
- [ ] `npm run build`.
- [ ] Manual smoke: each newly seeded lab opens and its assessment is satisfiable.

**Phase 1 exit:** 39 topics; every domain lab has ≥3; `general-ink` has 2; all gates green.

---

## Phase 2 — Core science labs

Add 12 topics across four labs. Each lab is a vertical slice; never add the ID to `LAB_IDS` before logic, component, and definition exist.

Every new lab definition in Phases 2–4 declares `id`, `name`, a unique `shortLabel`, `tagline`, `subjects`, `supportedActions`, `conditionVerbs` (one concrete valid `example` per verb), `defaultInitialLabConfig`, `defaultAssessmentCondition`, `defaultQuickChecks`, `predictionGate: "external"`, `runtime`, `configFields` (every key the initializer reads), `commandFields` (every payload key the component reads), and `prompt`. Subject hints: chemistry/optics/genetics → `science`; probability/linear algebra → `math`; digital logic/algorithms/SQL → `cs`.

### 2.1 Chemistry logic

Create `src/labs/chemistry-bench/chemistry-logic.ts`.

```ts
export interface ChemistryLabState {
  mode: "dilution" | "titration";
  stockMolarity: number;
  stockVolumeMl: number;
  finalVolumeMl: number;
  analyteMolarity: number;
  analyteVolumeMl: number;
  titrantMolarity: number;
  titrantAddedMl: number;
  indicator: "none" | "phenolphthalein" | "bromothymol_blue";
  stepCount: number;
}
```

- [ ] `createInitialChemistryState(cfg: Record<string, unknown>)`; defaults are 2.00 M stock, 25.0 mL stock, 500.0 mL final, titration 0.100 M / 25.0 mL / 0.100 M / 0 mL, indicator `"none"`.
- [ ] `computeDilution`: `molarity = stockMolarity * stockVolumeMl / finalVolumeMl`; `dilutionFactor = finalVolumeMl / stockVolumeMl`.
- [ ] Dilution pH uses strong acid HCl: `pH = -log10(molarity)`.
- [ ] Titration moles: acid `= analyteMolarity * analyteVolumeMl / 1000`; base `= titrantMolarity * titrantAddedMl / 1000`; volume L `= (analyteVolumeMl + titrantAddedMl) / 1000`.
  - Acid excess: `pH = -log10((acid - base) / volumeL)`.
  - Base excess: `pOH = -log10((base - acid) / volumeL)`, `pH = 14 - pOH`.
  - Equality: pH 7.
  - Clamp to `[0, 14]`.
- [ ] `equivalenceVolumeMl = (analyteMolarity * analyteVolumeMl) / titrantMolarity`.
- [ ] Indicator ranges: phenolphthalein 8.2–10.0 (colorless → pink); bromothymol blue 6.0–7.6 (yellow → blue).
- [ ] `molarity_near` in titration mode uses remaining acid moles / total volume.
- [ ] Clamp inputs; reject `NaN`/`Infinity`.
- [ ] Implement all ten verbs with `&&` / `||` splitting in the existing style: `molarity_near`, `ph_near`, `ph_gte`, `ph_lte`, `equivalence_volume_near`, `titrant_added_near`, `indicator_is`, `dilution_factor_near`, `stock_molarity_near`, `analyte_molarity_near`.
- [ ] Document ideal-solution assumptions.

Create `tests/labs/chemistry.test.ts`:

- [ ] 25.0 mL of 2.00 M → 500.0 mL gives 0.100 M and pH 1.00.
- [ ] 25.0 mL of 0.100 M HCl + 0.100 M NaOH equivalence is 25.0 mL, pH 7.
- [ ] pH is monotonic across the curve.
- [ ] Indicator colors at representative pH values.
- [ ] Every verb has true and false vectors.
- [ ] Snapshot round-trip.

- [ ] `npx vitest run tests/labs/chemistry.test.ts`.

### 2.2 Chemistry component, wiring, seeds

- [ ] `ChemistryBenchLab.tsx` with mode tabs, labeled sliders + numeric inputs, add-titrant button, indicator select, `aria-live` readout, assumptions note.
- [ ] Controller and snapshot follow the shared pattern.
- [ ] Create `src/labs/definitions/chemistry-bench.ts` with ten verbs, defaults, quick checks, prompt text, `runtime: "main"`, `predictionGate: "external"`.
- [ ] Add `"chemistry-bench"` to `LAB_IDS`, definitions index, lazy map, and the `firestore.rules` allowlist.
- [ ] Marble mapping: chemistry / chem → `chemistry-bench`, before the broad physics/science branches.
- [ ] Seeds:
  - [ ] `sci.chem.dilution_ph` — `{ mode: "dilution", stockMolarity: 2, stockVolumeMl: 25, finalVolumeMl: 50 }`; assessment `molarity_near:0.1,0.002&&ph_near:1,0.05`. Starts at 1.0 M / pH 0; the learner dilutes to 500 mL.
  - [ ] `sci.chem.titration_equivalence` — `{ mode: "titration", analyteMolarity: 0.1, analyteVolumeMl: 25, titrantMolarity: 0.1, titrantAddedMl: 0 }`; assessment `equivalence_volume_near:25,0.5&&titrant_added_near:25,0.5`.
  - [ ] `sci.chem.indicator_choice` — `{ mode: "titration", analyteMolarity: 0.1, analyteVolumeMl: 25, titrantMolarity: 0.1, titrantAddedMl: 0, indicator: "none" }`; assessment `indicator_is:phenolphthalein&&ph_gte:8`. The learner runs past equivalence and selects the indicator.
- [ ] DAG: dilution → titration (hard); titration → indicator (soft).
- [ ] `npm run typecheck`.
- [ ] `npx vitest run tests/labs/chemistry.test.ts tests/labs/manifest.test.ts tests/firestore.rules.test.ts`.

### 2.3 Probability logic

Create `src/labs/probability-bayes/probability-logic.ts`.

```ts
export interface ProbabilityLabState {
  prior: number;
  sensitivity: number;
  falsePositive: number;
  samples: number;
  seed: number;
  positivesObserved: number;
  observedPositiveRate: number;
  treeComplete: boolean;
}
```

- [ ] `computePosterior`: `(prior * sensitivity) / (prior * sensitivity + (1 - prior) * falsePositive)`; guard zero.
- [ ] `createInitialProbabilityState(cfg)` with defaults 1% prior, 99% sensitivity, 5% false positive, zero samples.
- [ ] `computeConfusion(state, population = 10000)`.
- [ ] `marginalPositiveRate`.
- [ ] `mulberry32(seed)`; no `Math.random`.
- [ ] `drawSamples(state, batch = 1000)`: two-stage sampling, 100,000 cap, deterministic seed increment.
- [ ] `evaluateProbabilityCondition` with eleven verbs: `prior_near`, `prior_gte`, `prior_lte`, `sensitivity_near`, `false_positive_near`, `false_positive_lte`, `posterior_near`, `posterior_gte`, `samples_gte`, `observed_rate_near`, `tree_complete`.
- [ ] Clamp probabilities to `[0, 1]`.

Create `tests/labs/probability.test.ts`:

- [ ] 1% / 99% / 5% → posterior 0.1667.
- [ ] 5% / 70% / 1% → posterior 0.786.
- [ ] Confusion counts sum to population.
- [ ] Same seed reproduces; different seed differs.
- [ ] Sample cap enforced.
- [ ] Every verb has true and false vectors.

- [ ] `npx vitest run tests/labs/probability.test.ts`.

### 2.4 Probability component, wiring, seeds

- [ ] `ProbabilityBayesLab.tsx` with sliders + numeric inputs, Bayes tree and confusion matrix tables, draw button, sample count/seed/rate, live region.
- [ ] Definition with eleven verbs, `runtime: "main"`, external gate.
- [ ] Add ID to `LAB_IDS`, definitions index, lazy map, rules.
- [ ] Marble mapping: probability / bayes / conditional / base rate → `probability-bayes`, before the math branch.
- [ ] Seeds:
  - [ ] `math.prob.base_rate` — `{ prior: 0.1, sensitivity: 0.99, falsePositive: 0.05 }`; assessment `posterior_near:0.167,0.01`. Starts at posterior 0.6875; the learner lowers the prior to 1%.
  - [ ] `math.prob.test_tradeoff` — `{ prior: 0.05, sensitivity: 0.7, falsePositive: 0.01 }`; assessment `posterior_gte:0.9&&false_positive_lte:0.002`. Baseline posterior is 0.786; cutting false positives to 0.2% raises it to 0.948.
  - [ ] `math.prob.sampling_convergence` — `{ prior: 0.01, sensitivity: 0.99, falsePositive: 0.05 }`; assessment `samples_gte:5000&&observed_rate_near:0.059,0.01`. No samples are drawn at load. Pick a seed whose 5,000-draw observed rate is inside the tolerance and assert that exact rate in the test; do not widen the tolerance past 0.01.
- [ ] DAG: base_rate → tradeoff (hard); base_rate → convergence (soft).
- [ ] `npm run typecheck`.
- [ ] `npx vitest run tests/labs/probability.test.ts tests/labs/manifest.test.ts tests/firestore.rules.test.ts`.

### 2.5 Optics logic

Create `src/labs/ray-optics/optics-logic.ts`.

```ts
export interface RayOpticsLabState {
  lensType: "convex" | "concave";
  focalLengthCm: number;
  objectDistanceCm: number;
  objectHeightCm: number;
  raysVisible: boolean;
}
```

- [ ] Signed `f = lensType === "convex" ? focalLengthCm : -focalLengthCm`.
- [ ] `createInitialOpticsState(cfg)` with defaults convex, 10 cm focal length, 30 cm object distance, 4 cm height, rays on.
- [ ] `di = f * do / (do - f)`; at `|do - f| < 0.01`, report at-focus and no image.
- [ ] `m = -di / do`; `imageHeight = m * objectHeight`.
- [ ] `real = di > 0`; `inverted = m < 0`; `virtual = di < 0`; `upright = m > 0`.
- [ ] All eight verbs; boolean verbs accept `true|false|1|0`.
- [ ] Clamp f `[1, 50]`, do `[1, 100]`, height `[0.5, 10]`.

Create `tests/labs/optics.test.ts`:

- [ ] f=10, do=20 → di=20, m=-1, real, inverted.
- [ ] f=10, do=5 → di=-10, m=2, virtual, upright.
- [ ] concave f=10, do=20 → di=-6.67, m=0.333, virtual, upright.
- [ ] do=f → at-focus, no NaN/Infinity.
- [ ] Every verb true and false.

- [ ] `npx vitest run tests/labs/optics.test.ts`.

### 2.6 Optics component, wiring, seeds

- [ ] `RayOpticsLab.tsx` with SVG lens/object/image, principal rays, numeric readout, sliders + inputs, rays toggle, text description.
- [ ] Definition with eight verbs, `runtime: "main"`, external gate.
- [ ] Add ID to `LAB_IDS`, definitions index, lazy map, rules.
- [ ] Marble mapping: lens/optic/mirror/refraction/focal → `ray-optics`, before physics.
- [ ] Seeds:
  - [ ] `sci.phys.thin_lens` — `{ lensType: "convex", focalLengthCm: 10, objectDistanceCm: 30, objectHeightCm: 4 }`; assessment `image_distance_near:20,0.5&&magnification_near:-1,0.05&&image_real_is:true`. Starts at `di = 15`, `m = −0.5`; the learner moves the object to 2f.
  - [ ] `sci.phys.magnifier` — `{ lensType: "convex", focalLengthCm: 10, objectDistanceCm: 8, objectHeightCm: 2 }`; assessment `image_distance_near:-10,0.5&&magnification_near:2,0.05&&image_real_is:false`. Starts at `di = −40`; the learner moves the object to 5 cm.
  - [ ] `sci.phys.diverging_lens` — `{ lensType: "concave", focalLengthCm: 10, objectDistanceCm: 10, objectHeightCm: 4 }`; assessment `lens_type_is:concave&&image_distance_near:-6.67,0.2&&magnification_near:0.333,0.01`. Starts at `di = −5`; the learner moves the object to 20 cm.
- [ ] DAG: thin lens → magnifier (hard); thin lens → diverging (soft).
- [ ] `npm run typecheck`.
- [ ] `npx vitest run tests/labs/optics.test.ts tests/labs/manifest.test.ts tests/firestore.rules.test.ts`.

### 2.7 Genetics logic

Create `src/labs/genetics/genetics-logic.ts`.

```ts
export type Genotype = "AA" | "Aa" | "aa";
export type InheritanceMode = "autosomal_dominant" | "autosomal_recessive" | null;

export interface GeneticsLabState {
  mode: "punnett" | "pedigree";
  parent1: Genotype;
  parent2: Genotype;
  punnett: string[];
  phenotypeRatio: number;
  carrierProbability: number;
  inheritanceMode: InheritanceMode;
  affectedCount: number;
  annotations: Record<string, "affected" | "unaffected" | "unknown">;
}
```

- [ ] `crossGenotypes` returns four cells in deterministic order.
- [ ] `createInitialGeneticsState(cfg)`: `mode` from config, `parent1`/`parent2` default `"Aa"`, `punnett` always empty, `inheritanceMode` from config or `null`.
- [ ] Pedigree mode initializes `annotations` from the static fixture (at least three affected) and derives `affectedCount`; Punnett mode starts with no cells filled.
- [ ] `dominantPhenotypeRatio` = dominant cells / recessive cells; `Infinity` when no recessive cells.
- [ ] `carrierProbabilityAmongUnaffected` for autosomal recessive.
- [ ] Static three-generation pedigree fixture in `pedigree.ts` with at least three affected members.
- [ ] `evaluateGeneticsCondition` with all eight verbs.
- [ ] `punnett` starts empty; `punnett_complete` is false until the learner presses "Fill square", even when both parents are preset. This keeps the fill action meaningful and the seed assessment requires one click.
- [ ] Treat derived fields as caches; recompute after every parent/mode/fill/annotation action.
- [ ] `simulate_offspring` returns exact expected counts; no randomness.

Create `tests/labs/genetics.test.ts`:

- [ ] Aa × Aa → cells AA, Aa, Aa, aa; ratio 3; carrier probability 2/3.
- [ ] AA × aa → all Aa; ratio Infinity; carrier probability among unaffected 1 (AA × AA → all AA, carrier probability 0).
- [ ] Pedigree consistent with recessive, inconsistent with dominant.
- [ ] Every verb true and false.
- [ ] No `Math.random`.

- [ ] `npx vitest run tests/labs/genetics.test.ts`.

### 2.8 Genetics component, wiring, seeds

- [ ] `GeneticsLab.tsx` with Punnett table, parent selects, fill button, pedigree SVG with focusable nodes, inheritance-mode select.
- [ ] Definition with eight verbs, `runtime: "main"`, external gate.
- [ ] Add ID to `LAB_IDS`, definitions index, lazy map, rules.
- [ ] Marble mapping: biology/genetics/heredity → `genetics`, before science.
- [ ] Seeds:
  - [ ] `sci.bio.mendel_ratios` — `{ mode: "punnett", parent1: "Aa", parent2: "Aa" }`; assessment `punnett_complete&&phenotype_ratio_near:3,0.01&&carrier_probability_near:0.667,0.002`.
  - [ ] `sci.bio.pedigree_recessive` — `{ mode: "pedigree", inheritanceMode: null }` + fixture annotations; assessment `inheritance_mode_is:autosomal_recessive&&affected_count_gte:3`. Starts unselected, so the learner must infer the mode from the pedigree.
  - [ ] `sci.bio.test_cross` — `{ mode: "punnett", parent1: "Aa", parent2: "aa" }`; assessment `punnett_complete&&phenotype_ratio_near:1,0.01`.
- [ ] DAG: Mendel → pedigree (soft); Mendel → test cross (hard).
- [ ] `npm run typecheck`.
- [ ] `npx vitest run tests/labs/genetics.test.ts tests/labs/manifest.test.ts tests/firestore.rules.test.ts`.

### 2.9 Phase 2 verification

- [ ] Update DAG count to 51.
- [ ] Extend `tests/curriculum/seed-conditions.test.ts` with every Phase 2 seed: initial config fails, documented actions pass.
- [ ] `npm run typecheck`.
- [ ] `npm test`.
- [ ] `npm run build`.
- [ ] Manual smoke: four new labs at 360 px, keyboard-only, gates, free/local AI.

---

## Phase 3 — CS and math labs

Add 9 topics across three labs.

### 3.1 Linear Algebra logic

Create `src/labs/linear-algebra/linear-logic.ts`.

```ts
export interface LinearAlgebraLabState {
  m00: number;
  m01: number;
  m10: number;
  m11: number;
  compositionOrder: "AB" | "BA";
}

/** Fixed second matrix used only to demonstrate non-commutativity. */
export const COMPANION_MATRIX = [[0, 1], [1, 0]] as const;
export function composeMatrices(
  a: readonly [number, number, number, number],
  b: readonly [number, number, number, number],
): [number, number, number, number];
```

- [ ] `computeMatrixStats`: determinant `m00*m11 - m01*m10`; trace `m00 + m11`; unit-square area `|determinant|`; basis independent `|determinant| > 1e-9`; real eigenvalue flag from the discriminant `trace² - 4*determinant >= 0`.
- [ ] `createInitialLinearState(cfg)` with identity defaults.
- [ ] `composeMatrices` returns `[a00*b00 + a01*b10, a00*b01 + a01*b11, a10*b00 + a11*b10, a10*b01 + a11*b11]`.
- [ ] `evaluateLinearCondition` implements all ten verbs, including `composition_order_is:AB|BA`; compare the composed matrix under `AB` vs `BA` and report which order the learner selected **and** whether the two orders differ.
- [ ] Clamp entries to `[-5, 5]`.
- [ ] Do not use `mathjs`; the 2×2 operations are four lines each and pure functions keep the lab dependency-free.

Create `tests/labs/linear-algebra.test.ts`:

- [ ] Shear `[[1,1],[0,1]]` → determinant 1, trace 2, area 1.
- [ ] Rotation 90° `[[0,-1],[1,0]]` → determinant 1, trace 0, area 1.
- [ ] Scaling `[[2,0],[0,3]]` → determinant 6, area 6.
- [ ] Singular matrix → basis independent false.
- [ ] Composition: shear `A=[[1,1],[0,1]]` with `COMPANION_MATRIX` gives `AB=[[1,1],[1,0]]` and `BA=[[0,1],[1,1]]`; `composition_order_is:AB` and `:BA` are distinguishable.
- [ ] Every verb true and false.

- [ ] `npx vitest run tests/labs/linear-algebra.test.ts`.

### 3.2 Linear Algebra component, wiring, seeds

- [ ] `LinearAlgebraLab.tsx` with matrix inputs, SVG grid/basis/unit square, determinant/area readout, eigenvalue direction toggle, composition order select.
- [ ] Definition with ten verbs, `runtime: "main"`, external gate.
- [ ] Add ID to `LAB_IDS`, definitions index, lazy map, rules.
- [ ] Marble mapping: matrix/linear algebra/determinant/eigen → `linear-algebra`, before math.
- [ ] Seeds:
  - [ ] `math.linalg.shear` — `{ m00: 1, m01: 0, m10: 0, m11: 1 }` (identity); assessment `m00_near:1,0.01&&m01_near:1,0.01&&m10_near:0,0.01&&m11_near:1,0.01&&determinant_near:1,0.01`. The learner sets `m01 = 1`.
  - [ ] `math.linalg.rotation` — `{ m00: 1, m01: 0, m10: 0, m11: 1 }` (identity); assessment `m00_near:0,0.01&&m01_near:-1,0.01&&m10_near:1,0.01&&m11_near:0,0.01`. The learner enters the 90° rotation.
  - [ ] `math.linalg.determinant_area` — `{ m00: 1, m01: 0, m10: 0, m11: 1 }` (identity); assessment `determinant_near:6,0.05&&unit_square_area_near:6,0.05`. The learner scales to `diag(2,3)`.
- [ ] DAG: shear → rotation (soft); determinant_area → shear (soft).
- [ ] `npm run typecheck`.
- [ ] `npx vitest run tests/labs/linear-algebra.test.ts tests/labs/manifest.test.ts tests/firestore.rules.test.ts`.

### 3.3 Digital Logic logic

Create `src/labs/digital-logic/logic-lab-logic.ts`.

```ts
export type GateKind = "AND" | "OR" | "NOT" | "NAND";
export interface GateNode {
  id: string;
  kind: GateKind;
  inputs: [string, string] | [string];
}
export interface LogicLabState {
  gates: GateNode[];
  wires: Record<string, string>;
  outputs: { out: string; carry?: string };
  inputA: boolean;
  inputB: boolean;
  truthTable: Array<{ a: boolean; b: boolean; out: boolean }>;
  truthTableComplete: boolean;
}
```

- [ ] `evaluateCircuit(state)` rejects cycles, evaluates gates deterministically, returns outputs.
- [ ] `createInitialLogicState(cfg)` builds the starter circuits from `initialPreset` (`or_only`, `xor_no_carry`, `nand_xor_redundant`); defaults to a blank circuit.
- [ ] `truthTableForCircuit` enumerates all input combinations from the current circuit.
- [ ] `truthTableComplete` is a **learner-verified** flag: it starts `false` and `verify_truth_table` sets it only when all four rows are evaluated without error. The computed table alone does not satisfy it.
- [ ] `implementsGate(state, kind)` compares the circuit's truth table to the target.
- [ ] `implementsHalfAdder` checks `outputs.out` and `outputs.carry` against sum/carry across all rows.
- [ ] `nandOnly`, `gateCount`, `depth` helpers.
- [ ] Actions include `add_gate`, `delete_gate`, `set_wire`, `set_input`, `verify_truth_table`, `reset`.
- [ ] All eight verbs; boolean verbs accept `true|false|1|0`.
- [ ] Reject more than six gates or more than two inputs in v1.
- [ ] Reference solutions available through a "Load solution" button (gate IDs fixed and stable), never as the seed's initial config:

| Reference solution | Gates |
|---|---|
| XOR from AND/OR/NOT | `or1 = OR(A,B)`, `nand1 = NAND(A,B)`, `not1 = NOT(nand1)`, `and1 = AND(or1,not1)` → out = and1 |
| Half adder | `or1 = OR(A,B)`, `nand1 = NAND(A,B)`, `not1 = NOT(nand1)`, `and1 = AND(or1,not1)` → out = and1; `and2 = AND(A,B)` → carry = and2 |
| NAND-only XOR | `n1 = NAND(A,B)`, `n2 = NAND(A,n1)`, `n3 = NAND(B,n1)`, `n4 = NAND(n2,n3)` → out = n4 |

Create `tests/labs/digital-logic.test.ts`:

- [ ] AND/OR/NOT/NAND truth tables.
- [ ] XOR built from AND/OR/NOT implements XOR.
- [ ] XOR built from four NANDs implements XOR and `nand_only`.
- [ ] Half adder truth table; `implementsHalfAdder` fails when carry is missing.
- [ ] Cycle detection.
- [ ] Seed starters fail their assessments before edits; each reference solution passes after `verify_truth_table`.
- [ ] Every verb true and false.

- [ ] `npx vitest run tests/labs/digital-logic.test.ts`.

### 3.4 Digital Logic component, wiring, seeds

- [ ] `DigitalLogicLab.tsx` with gate palette, two input toggles, gate slots, wire selects, truth-table table, gate/depth readout, cycle error in `aria-live`.
- [ ] Keyboard placement: select slot with arrows, add gate with Enter, wire with a labeled select. No drag-only path.
- [ ] Definition with eight verbs, `runtime: "main"`, external gate.
- [ ] Add ID to `LAB_IDS`, definitions index, lazy map, rules.
- [ ] Marble mapping: logic gate/truth table/boolean/nand → `digital-logic`, before cs/computing.
- [ ] Seeds (each starts below its target; the reference solution is one button away but not preset):
  - [ ] `cs.logic.xor_gates` — `{ initialPreset: "or_only", inputA: false, inputB: false }` → `or1 = OR(A,B)` → out = or1; assessment `implements_xor&&truth_table_complete`. The learner adds the NAND/NOT/AND branch and verifies the table.
  - [ ] `cs.logic.half_adder` — `{ initialPreset: "xor_no_carry", inputA: false, inputB: false }` → `or1 = OR(A,B)`, `nand1 = NAND(A,B)`, `not1 = NOT(nand1)`, `and1 = AND(or1,not1)` → out = and1, no carry; assessment `implements_half_adder&&truth_table_complete`. The learner adds `and2 = AND(A,B)` as carry and verifies the table.
  - [ ] `cs.logic.nand_xor` — `{ initialPreset: "nand_xor_redundant", inputA: false, inputB: false }` → `n1..n4` correct XOR plus a redundant `n5 = NAND(A,A)` → out = n4 (5 gates); assessment `implements_xor&&nand_only&&gate_count_lte:4&&truth_table_complete`. The learner deletes `n5` and verifies the table.
- [ ] DAG: xor_gates → half_adder (hard); xor_gates → nand_xor (soft).
- [ ] `npm run typecheck`.
- [ ] `npx vitest run tests/labs/digital-logic.test.ts tests/labs/manifest.test.ts tests/firestore.rules.test.ts`.

### 3.5 Algorithms logic

Create `src/labs/algorithms/algorithms-logic.ts`.

```ts
export type AlgorithmId = "binary_search" | "bubble_sort" | "bfs";
export interface AlgorithmsLabState {
  algorithm: AlgorithmId;
  array: number[];
  target: number;
  start: string;
  steps: number;
  comparisons: number;
  swaps: number;
  visited: number[];
  found: boolean;
  complexity: string;
}

/** Fixed fixtures; no randomness and no timing. */
export const BINARY_SEARCH_ARRAY = [2, 5, 8, 12, 16, 23, 38, 56, 72, 91] as const; // target 23
export const BUBBLE_SORT_ARRAY = [5, 1, 4, 2, 8] as const; // 4 swaps to sort
export const BFS_GRAPH = {
  A: ["B", "C"],
  B: ["A", "D"],
  C: ["A", "D"],
  D: ["B", "C", "E"],
  E: ["D"],
} as const; // start A, target E
```

- [ ] Deterministic step functions: `stepBinarySearch`, `stepBubbleSort`, `stepBfs`.
- [ ] `createInitialAlgorithmsState(cfg)`: `steps`, `comparisons`, `swaps` zero, `visited` empty, `found` false; BFS defaults `start` to `"A"`.
- [ ] BFS visits in fixed alphabetical-neighbour order; `visited` is the discovery order.
- [ ] `complexity` strings are exactly `O(log n)`, `O(n²)`, and `O(V+E)` for display.
- [ ] `complexity_is` accepts `log_n`, `n_squared`, or `v_plus_e` (not `O(...)`: the condition catalog strips parentheses, so parenthesized arguments would be mangled); map the token to the display string.
- [ ] Fixed arrays/graphs per seed; no timing or randomness.
- [ ] `array_sorted` checks ascending order for the sort algorithm, not for search/BFS.
- [ ] All eight verbs.
- [ ] Clamp array length to 32; target must be in range or handled as not found.

Create `tests/labs/algorithms.test.ts`:

- [ ] Binary search finds target 23 in `BINARY_SEARCH_ARRAY` in ≤4 comparisons.
- [ ] Binary search on an unsorted array is rejected or reports not found.
- [ ] Bubble sort sorts and counts swaps deterministically.
- [ ] BFS finds a reachable target and counts visited nodes.
- [ ] Every verb true and false.

- [ ] `npx vitest run tests/labs/algorithms.test.ts`.

### 3.6 Algorithms component, wiring, seeds

- [ ] `AlgorithmsLab.tsx` with algorithm select, array/target display, step/run/reset controls, counters, visited list, complexity readout.
- [ ] Definition with eight verbs, `runtime: "main"`, external gate.
- [ ] Add ID to `LAB_IDS`, definitions index, lazy map, rules.
- [ ] Marble mapping: algorithm/binary search/sorting/graph traversal/big-o → `algorithms`, before computing.
- [ ] Seeds:
  - [ ] `cs.algo.binary_search` — `{ algorithm: "binary_search", array: BINARY_SEARCH_ARRAY, target: 23 }`; assessment `algorithm_is:binary_search&&target_found&&comparisons_lte:4`.
  - [ ] `cs.algo.bubble_sort` — `{ algorithm: "bubble_sort", array: BUBBLE_SORT_ARRAY, target: 0 }`; assessment `algorithm_is:bubble_sort&&array_sorted&&swaps_lte:4`.
  - [ ] `cs.algo.bfs` — `{ algorithm: "bfs", start: "A", target: "E" }`; assessment `algorithm_is:bfs&&target_found&&visited_count_lte:5`.
- [ ] DAG: binary_search → bubble_sort (soft); binary_search → bfs (soft).
- [ ] `npm run typecheck`.
- [ ] `npx vitest run tests/labs/algorithms.test.ts tests/labs/manifest.test.ts tests/firestore.rules.test.ts`.

### 3.7 Phase 3 verification

- [ ] Update DAG count to 60.
- [ ] Extend `tests/curriculum/seed-conditions.test.ts` with every Phase 3 seed: initial config fails, documented actions pass.
- [ ] `npm run typecheck`.
- [ ] `npm test`.
- [ ] `npm run build`.
- [ ] Manual smoke: three new labs at 360 px, keyboard-only, gates.

---

## Phase 4 — SQL Query Lab

Add 3 topics; this is the only lab with a new runtime dependency.

### 4.1 Dependency and worker

- [ ] `npm install sql.js` (runtime dependency).
- [ ] `npm install -D @types/sql.js` (sql.js ships JS, not TypeScript declarations).
- [ ] Confirm the license (MIT) and the installed version in `package.json`.
- [ ] Add `/// <reference lib="webworker" />` at the top of `sql-worker.ts` so `self` and worker globals typecheck without adding `webworker` to the app tsconfig `lib`.
- [ ] Create `src/labs/sql-query/sql-worker.ts`:
  - Loads `sql.js` WASM lazily.
  - Creates a fixed in-memory database with `customers`, `orders`, `products` and deterministic seed rows.
  - Accepts `{ query }` messages.
  - Enforces: one statement, `SELECT`/`WITH` only, ≤2,000 characters, ≤500 rows, ≤20 columns.
  - Returns `{ columns, rows, error }`.
- [ ] Vite worker URL: `new Worker(new URL("./sql-worker.ts", import.meta.url), { type: "module" })`.
- [ ] WASM locate URL via Vite `?url` import.
- [ ] On WASM load failure, return a structured error the UI can show with a retry button.

### 4.2 SQL logic

Create `src/labs/sql-query/sql-logic.ts`.

```ts
export interface SqlLabState {
  query: string;
  resultRows: unknown[][];
  rowCount: number;
  columns: string[];
  error: string | null;
  queryCount: number;
  usesJoin: boolean;
  usesGroupBy: boolean;
  usesHaving: boolean;
  usesWhere: boolean;
  usesOrderBy: boolean;
  usesSelectStar: boolean;
}
```

- [ ] `analyzeQuery(query)` returns the boolean flags, ignoring string literals and comments.
- [ ] `createInitialSqlState(cfg)` copies `initialQuery` into `query`; results empty, count zero.
- [ ] `expectedResultFor(topicId)` fixture results.
- [ ] `evaluateSqlCondition(state, condition, topicId)` implements eleven verbs; `result_matches_expected` compares against `expectedResultFor(topicId)`.
- [ ] `result_matches_expected` compares normalized rows (stable column order, string/number normalization). Expected fixtures declare whether row order matters; when it does not, sort both sides by a stable string key before comparing.
- [ ] `columns_are` accepts a comma-separated list.
- [ ] `queryCount` counts executions, not edits; `result_matches_expected` is false before the first run.
- [ ] No SQL execution in this module.
- [ ] Seed config uses `initialQuery`; the component copies it into `state.query` on load. A starter query is never executed automatically.

Fixed database (`src/labs/sql-query/schema.ts`, deterministic rows):

```sql
CREATE TABLE customers (id INTEGER PRIMARY KEY, name TEXT, city TEXT);
CREATE TABLE products  (id INTEGER PRIMARY KEY, name TEXT, category TEXT, price REAL);
CREATE TABLE orders    (id INTEGER PRIMARY KEY, customer_id INTEGER, product_id INTEGER, quantity INTEGER, order_date TEXT);
```

| Table | Rows |
|---|---|
| customers | `(1,'Ada','Berlin')`, `(2,'Ben','Paris')`, `(3,'Cy','Berlin')`, `(4,'Di','Rome')` |
| products | `(1,'Keyboard','electronics',80)`, `(2,'Mouse','electronics',25)`, `(3,'Notebook','stationery',5)`, `(4,'Pen','stationery',2)` |
| orders | `(1,1,1,2,'2026-01-05')`, `(2,1,3,5,'2026-01-06')`, `(3,2,2,1,'2026-01-07')`, `(4,3,4,10,'2026-01-08')`, `(5,3,1,1,'2026-01-09')` |

Seed queries and expected results:

| Topic | Query | Expected |
|---|---|---|
| `cs.sql.filter_sort` | `SELECT name, city FROM customers WHERE city = 'Berlin' ORDER BY name;` | `[['Ada','Berlin'],['Cy','Berlin']]` (ordered) |
| `cs.sql.join` | `SELECT c.name, p.name FROM orders o JOIN customers c ON c.id = o.customer_id JOIN products p ON p.id = o.product_id ORDER BY o.id;` | `[['Ada','Keyboard'],['Ada','Notebook'],['Ben','Mouse'],['Cy','Pen'],['Cy','Keyboard']]` |
| `cs.sql.group_having` | `SELECT category, SUM(quantity) AS units FROM orders o JOIN products p ON p.id = o.product_id GROUP BY category HAVING SUM(quantity) >= 3;` | `[['electronics',4],['stationery',15]]` (order-insensitive; sort by category) |

Create `tests/labs/sql-query.test.ts`:

- [ ] Query analysis: join, group by, having, where, order by, select star.
- [ ] Analysis ignores keywords inside string literals and comments.
- [ ] Result comparison matches identical rows regardless of row order when expected order is not specified.
- [ ] Column comparison.
- [ ] Every verb true and false.
- [ ] No WASM import in the default test suite.

- [ ] `npx vitest run tests/labs/sql-query.test.ts`.

### 4.3 SQL component, wiring, seeds

- [ ] `SqlQueryLab.tsx` with schema browser, SQL textarea, Run button, result table, expected-vs-actual diff, query counter, error region; `checkCondition` passes `topic.id` to `evaluateSqlCondition`.
- [ ] Worker lifecycle: create on lab mount, terminate on unmount; retry on failure.
- [ ] Definition with eleven verbs, `runtime: "worker"`, external gate.
- [ ] Add ID to `LAB_IDS`, definitions index, lazy map, rules.
- [ ] Marble mapping: sql/database/query/join/group by → `sql-query`, before computing.
- [ ] Seeds:
  - [ ] `cs.sql.filter_sort` — `{ initialQuery: "SELECT * FROM customers;" }`; assessment `result_matches_expected&&uses_where&&uses_order_by&&no_select_star`.
  - [ ] `cs.sql.join` — `{ initialQuery: "SELECT * FROM orders;" }`; assessment `result_matches_expected&&uses_join`.
  - [ ] `cs.sql.group_having` — `{ initialQuery: "SELECT category FROM products;" }`; assessment `result_matches_expected&&uses_group_by&&uses_having&&query_count_lte:3`.
  - [ ] Each starter must fail its assessment before the first run.
- [ ] DAG: filter_sort → join (hard); join → group_having (hard).
- [ ] `npm run typecheck`.
- [ ] `npx vitest run tests/labs/sql-query.test.ts tests/labs/manifest.test.ts tests/firestore.rules.test.ts`.

### 4.4 Phase 4 verification

- [ ] Update DAG count to 63.
- [ ] Extend `tests/curriculum/seed-conditions.test.ts` with every SQL seed: starter query fails, expected query passes.
- [ ] `npm run typecheck`.
- [ ] `npm test`.
- [ ] `npm run build` — confirm the SQL worker/WASM is a separate lazy asset and the initial bundle stays flat.
- [ ] Manual smoke: run each seed query; verify caps, rejection messages, and retry state.
- [ ] Confirm no network request after the WASM asset loads.

---

## Phase 5 — Optional platform backlog (not execution scope)

These are parked until the content cycle is complete and separately approved:

- [ ] Prediction-discrepancy logging (ephemeral first; Firestore only with a rules change).
- [ ] Mastery-aware practice queue across the DAG.
- [ ] First-class accessibility preset (keyboard steppers for every lab, high contrast).
- [ ] Deterministic AI co-pilot hint rubric and eval set.
- [ ] Teacher/classroom layer, assignment links, read-only progress.
- [ ] Molecular viewer, orbital mechanics, PID, SPICE.
- [ ] Multiplayer/collaboration, marketplace.

Do **not** start these as part of this plan.

---

## Cross-cutting checks

### C.1 Free/local mode

- [ ] `LLM_PROVIDER=pi`, no paid key.
- [ ] Open one seeded topic per new lab and complete the assessment.
- [ ] Network tab stays empty while interacting (except SQL's local WASM asset load).

### C.2 Prompt coverage

- [ ] `npx vitest run tests/labs/manifest.test.ts tests/ai/prompt-eval.test.ts`.
- [ ] Every lab ID and verb appears in the generated-topic instruction.
- [ ] Every lab command action maps to a supported action.

### C.3 Documentation

- [ ] Append a "Lab expansion (2026-12-16)" section to `roadmap_spec.md` linking the spec and plan, with 16 labs / 63 topics.
- [ ] Update `README.md` only if it states a lab count.
- [ ] Do not modify the research report.

### C.4 Final gates

- [ ] `npm run typecheck`.
- [ ] `npm test` — record final count.
- [ ] `npm run build` — record final output.
- [ ] Confirm `sql.js` is the only new runtime dependency.
- [ ] Confirm `security_spec.md` invariants are unchanged.
- [ ] Confirm the free/local AI smoke path passes.

---

## Appendix A — Topic count ledger

| Stage | Topics | New |
|---|---:|---:|
| Baseline | 11 | — |
| Phase 1 complete | 39 | 28 |
| Phase 2 complete | 51 | 12 |
| Phase 3 complete | 60 | 9 |
| Phase 4 complete | 63 | 3 |

Per-lab final counts: python 9, visual 6, physics 6, electronics 4, stats 4, music 4, economics 4, general-ink 2, chemistry 3, probability 3, optics 3, genetics 3, linear algebra 3, digital logic 3, algorithms 3, SQL 3.

---

## Appendix B — New lab verb catalogs

| Lab | Verbs |
|---|---|
| `chemistry-bench` | `molarity_near`, `ph_near`, `ph_gte`, `ph_lte`, `equivalence_volume_near`, `titrant_added_near`, `indicator_is`, `dilution_factor_near`, `stock_molarity_near`, `analyte_molarity_near` |
| `probability-bayes` | `prior_near`, `prior_gte`, `prior_lte`, `sensitivity_near`, `false_positive_near`, `false_positive_lte`, `posterior_near`, `posterior_gte`, `samples_gte`, `observed_rate_near`, `tree_complete` |
| `ray-optics` | `lens_type_is`, `focal_length_near`, `object_distance_near`, `image_distance_near`, `magnification_near`, `image_real_is`, `image_virtual_is`, `image_upright_is` |
| `genetics` | `mode_is`, `parent1_is`, `parent2_is`, `punnett_complete`, `phenotype_ratio_near`, `carrier_probability_near`, `inheritance_mode_is`, `affected_count_gte` |
| `linear-algebra` | `m00_near`, `m01_near`, `m10_near`, `m11_near`, `determinant_near`, `trace_near`, `unit_square_area_near`, `basis_independent`, `eigenvalue_real`, `composition_order_is` |
| `digital-logic` | `implements_xor`, `implements_half_adder`, `nand_only`, `gate_count_lte`, `truth_table_complete`, `has_cycle`, `output_is`, `inputs_gte` |
| `algorithms` | `algorithm_is`, `target_found`, `comparisons_lte`, `swaps_lte`, `array_sorted`, `visited_count_lte`, `complexity_is`, `steps_gte` |
| `sql-query` | `result_matches_expected`, `row_count_lte`, `columns_are`, `uses_join`, `uses_group_by`, `uses_having`, `uses_where`, `uses_order_by`, `no_select_star`, `query_count_lte`, `error_is` |

---

## Appendix C — Verification matrix

| Gate | Command | When |
|---|---|---|
| Types | `npm run typecheck` | Every task |
| Targeted tests | `npx vitest run <file>` | After each logic module |
| Full suite | `npm test` | End of each phase |
| Production build | `npm run build` | End of each phase |
| Rules | `npx vitest run tests/firestore.rules.test.ts` | After each lab ID |
| DAG | `npx vitest run tests/curriculum/dag.test.ts` | After each content phase |
| Seed gates | `npx vitest run tests/curriculum/seed-conditions.test.ts` | After each content phase |
| Manifest | `npx vitest run tests/labs/manifest.test.ts` | After each definition |
| Manual a11y | keyboard-only + 360 px | Each new lab |

---

## Appendix D — Rollback notes

- Phase 0 is a refactor. Every module can be restored from its previous literal data; the existing 184 tests gate it. Revert individual tasks if the lazy map or prompt derivation destabilizes.
- Phase 1 is additive content in `src/curriculum/seed/topics.ts` plus test-count updates.
- Phases 2–4 are new folders plus one ID each in `LAB_IDS`, `lab-components.tsx`, `firestore.rules`, and the definitions index. Removing the ID and folder reverts that lab.
- `sql.js` is the only dependency change; removing the SQL lab means removing the package and the worker/WASM imports.
- No database migration or server state is involved.

---

## Appendix E — Phase 1 content sheets (28 topics)

Each row is the copy the implementation should use as the starting point. `Type` is the `TopicSchema.type`; all topics use `ageRange: [13, 99]` unless the row says otherwise. Every topic also gets `sampleQuestion` and a multiple-choice `conceptualCheck`; the conceptual focus is listed.

### Python Trace (4)

| ID | Title / type | Evidence | Misconception | Prediction (correct) | Conceptual focus |
|---|---|---|---|---|---|
| `py.functions.call_stack` | "Function Calls & Stack Frames" / procedural | Step into `add` and watch the stack grow from `<module>` to `add`; `total` lives in the `add` frame. | "Function locals persist in the caller's frame"; "A returned value is the frame itself." | Inside `add`, frames = 1 / 2 / 3 (2) | Why a new frame isolates locals |
| `py.dicts.aliasing` | "Dict Aliasing: Two Names, One Object" / representational | `b = a` points both names at the same heap object; `b["x"] = 2` changes what `a` sees. | "Assignment copies a dict"; "Changing a key rebinds the variable." | `a["x"]` prints 1 / 2 (2) | Name binding vs object mutation |
| `py.recursion.stack` | "Recursion & the Call Stack" / procedural | Each recursive call pushes a frame; the base case unwinds them in reverse. | "Recursive calls share one local `n`"; "The stack grows after the base case." | Deepest `fact(5)` frames = 2 / 3 / 5 (5) | Stack growth and unwinding |
| `py.mutation.append` | "List Mutation Through an Alias" / representational | `y = x`; `y.append(1)` and `x.append(2)` both change the one list. | "`y = x` copies the list"; "`append` returns a new list." | Items in `x` = 0 / 1 / 2 (2) | In-place mutation |

### Visual Math (3)

| ID | Title / type | Evidence | Misconception | Prediction (correct) | Conceptual focus |
|---|---|---|---|---|---|
| `math.calc.riemann_sums` | "Riemann Sums & Integral Error" / representational | More rectangles shrink the gap to the exact area; right endpoints overestimate an increasing curve. | "A finite Riemann sum equals the integral"; "Doubling `n` always halves the error exactly." | Doubling rectangles: error halves / stays / doubles (roughly halves) | Limit of approximations |
| `math.calc.derivative_tangent` | "Tangent Slope at a Point" / representational | At `x = 1.5` on `y = x²`, the tangent slope is 3; move `x` and the slope changes. | "The derivative is the same everywhere"; "Tangent slope equals the function value." | Slope at 1.5 = 1.5 / 3 / 4.5 (3) | Derivative as local slope |
| `math.calc.stretch_derivative` | "Vertical Stretch & the Derivative" / representational | Doubling `f` to `2x²` doubles every `y` and doubles the tangent slope at the same `x`. | "Vertical stretch does not affect slope"; "The derivative scales by `curveA²`." | Slope at 1.5 after doubling = 3 / 6 (6) | Scaling rules for derivatives |

### Physics Motion (3)

| ID | Title / type | Evidence | Misconception | Prediction (correct) | Conceptual focus |
|---|---|---|---|---|---|
| `sci.phys.collisions` | "Elastic Collisions: Equal Masses Swap" / representational | With `m1 = m2` and `e = 1`, the velocities swap and kinetic energy is conserved. | "Elastic means no forces act"; "Equal masses stop after colliding." | Velocities swap / both become zero (swap) | Momentum and energy together |
| `sci.phys.collision_energy_loss` | "Inelastic Collisions & Energy Loss" / representational | Lower `e` loses kinetic energy while momentum stays conserved. | "Momentum is lost in inelastic collisions"; "KE is conserved whenever momentum is." | KE is conserved / reduced (reduced) | Separate conservation laws |
| `sci.phys.wave_phase` | "Wave Phase & Destructive Interference" / representational | `0°` doubles the amplitude; `180°` cancels two identical waves. | "Waves destroy each other permanently"; "`180°` is in phase." | `180°` waves add / cancel (cancel) | Superposition |

### Electronics (4)

| ID | Title / type | Evidence | Misconception | Prediction (correct) | Conceptual focus |
|---|---|---|---|---|---|
| `sci.elec.series_parallel` | "Parallel Resistance & Current" / procedural | Two 30 Ω resistors in parallel give 15 Ω; 12 V drives 0.8 A. | "Parallel resistances add"; "Equivalent resistance is always larger than the smallest resistor." | 30‖30 = 15 / 30 / 60 Ω (15) | Reciprocal resistance rule |
| `sci.elec.logic_gates` | "XOR & Truth Tables" / representational | XOR is 1 only when inputs differ; verify all four rows. | "XOR is OR"; "XOR outputs 1 when both inputs match." | XOR(1,1) = 0 / 1 (0) | Difference detector |
| `sci.elec.series_current` | "Series Resistance & Current" / procedural | 30 Ω + 30 Ω in series is 60 Ω; 9 V drives 0.15 A. | "Current is used up by the first resistor"; "Series resistance is the average." | 30 + 30 = 15 / 30 / 60 Ω (60) | One path, shared current |
| `sci.elec.half_adder` | "Half Adder: Sum & Carry" / representational | 1 + 1 gives sum 0 and carry 1; the truth table separates the two outputs. | "Sum and carry are the same bit"; "A half adder adds three bits." | 1 + 1 = sum 0 carry 1 / sum 1 carry 1 (0,1) | Binary addition |

### Statistics (4)

| ID | Title / type | Evidence | Misconception | Prediction (correct) | Conceptual focus |
|---|---|---|---|---|---|
| `math.stats.z_tail` | "Z-Scores & the Right Tail" / procedural | At `z = 1.96`, the right tail is about 0.025, below 0.05. | "`z` is the probability"; "The right tail at 1.96 is 0.95." | Right tail ≈ 0.05 / 0.32 / 0.95 (0.05) | Standardizing and tail area |
| `math.stats.regression_outlier` | "Outliers & R²" / procedural | Adding a far point drags the least-squares line and lowers R². | "Outliers always improve fit"; "R² ignores outliers." | R² rises / falls (falls) | Leverage and residuals |
| `math.stats.correlation_strength` | "Correlation Strength & Sign" / conceptual | `r` near ±1 is strong; the sign gives direction; `r` near 0 is weak. | "Correlation proves causation"; "`r = 0.9` means 90% of points lie on the line." | `r = 0.9` is strong / weak (strong) | Magnitude vs causation |
| `math.stats.tail_symmetry` | "Left and Right Tails" / representational | At `z = 1.96`, `Φ(z) ≈ 0.975`, so the left tail is above 0.9. | "Left and right tails are equal at positive `z`"; "Total area is 2." | Left tail above / below 0.9 (above) | Complement rule |

### Music Theory (4)

| ID | Title / type | Evidence | Misconception | Prediction (correct) | Conceptual focus |
|---|---|---|---|---|---|
| `math.music.intervals` | "Interval Size in Semitones" / representational | A perfect fifth spans 7 semitones; count half-steps on the piano. | "A fifth means 5 semitones"; "Interval size ignores letter names." | Perfect fifth = 5 / 7 / 12 (7) | Counting half-steps |
| `math.music.progressions` | "Chord Functions in a Key" / representational | In C major, I–IV–V–I uses degrees 1, 4, 5; the dominant is degree 5. | "Roman numerals are fixed chords"; "The dominant is the tonic." | Dominant in C = C / F / G (G) | Scale degrees and function |
| `math.music.triads` | "Major vs Minor Triads" / representational | C–E–G is major (4 + 3 semitones); lower the third for minor. | "Quality depends only on the root"; "A triad has four notes." | C–E–G = major / minor (major) | Third determines quality |
| `math.music.circle_of_fifths` | "Circle of Fifths Navigation" / representational | One step clockwise from C is G; build a progression in G to apply the key. | "Clockwise moves by a fourth"; "F is clockwise from C." | Clockwise from C = G / F (G) | Key relationships |

### Economics (4)

| ID | Title / type | Evidence | Misconception | Prediction (correct) | Conceptual focus |
|---|---|---|---|---|---|
| `econ.supply_demand` | "Demand Shifts & Equilibrium" / representational | A rightward demand shift raises both equilibrium price and quantity. | "A demand shift moves along the curve"; "Higher demand lowers price." | Price rises / falls (rises) | Shift vs movement |
| `econ.nash_equilibrium` | "Nash Equilibrium in a 2×2 Game" / procedural | In the prisoner's dilemma, (Defect, Defect) is the only Nash cell. | "Cooperation is always Nash"; "Nash means socially optimal." | Mutual silence / mutual confession (confession) | Best responses |
| `econ.consumer_surplus` | "Consumer Surplus & Price" / representational | Surplus is the area under demand above price; a higher price shrinks it. | "Consumer surplus is total spending"; "Surplus is producer-only." | Higher price: surplus rises / falls (falls) | Welfare geometry |
| `econ.dominant_strategy` | "Strictly Dominant Strategies" / conceptual | Defect beats Cooperate for both players in the default prisoner's dilemma. | "Dominant means highest joint payoff"; "A dominant strategy depends on the other player." | Defect strictly dominant = yes / no (yes) | Dominance definition |

### General Ink (2)

| ID | Title / type | Evidence | Misconception | Prediction (correct) | Conceptual focus |
|---|---|---|---|---|---|
| `gen.reflection.own_words` | "Explain It in Your Own Words" / conceptual | A useful reflection names the idea, an example, and one uncertainty. | "Copying the definition counts as reflection"; "Longer is always better." | Draft one sentence first = yes / no (yes) | Self-explanation |
| `gen.annotation.image` | "Annotate the Main Idea" / representational | Two observations plus a one-sentence caption locate the main idea in the source. | "Annotations are decorations"; "Only the whole source matters." | Find the main-idea region first = yes / no (yes) | Evidence-based observation |

---

## Appendix F — Phase 2–4 content sheets (24 topics)

### Chemistry (3)

| ID | Title / type | Evidence | Misconception | Prediction (correct) | Conceptual focus |
|---|---|---|---|---|---|
| `sci.chem.dilution_ph` | "Dilution & pH" / procedural | 25 mL of 2 M stock diluted to 500 mL gives 0.100 M and pH 1.00; a 20× dilution raises pH by `log10(20) ≈ 1.30`. | "pH doubles when concentration halves"; "Dilution changes the number of moles." | pH rise for 20× = 0.7 / 1.3 / 2.0 (1.3) | Logarithmic pH |
| `sci.chem.titration_equivalence` | "Titration Equivalence" / procedural | 25.0 mL of 0.100 M HCl needs 25.0 mL of 0.100 M NaOH; strong/strong equivalence is pH 7. | "Equivalence always means equal volumes"; "Equivalence is always pH 7 for every acid/base pair." | Strong/strong equivalence pH = 4 / 7 / 10 (7) | Stoichiometry |
| `sci.chem.indicator_choice` | "Choosing an Indicator" / conceptual | Phenolphthalein changes at pH 8.2–10.0; bromothymol blue at 6.0–7.6. | "Indicators always change at pH 7"; "The indicator changes the equivalence point." | Strong base endpoint: phenolphthalein / bromothymol blue (phenolphthalein) | Indicator range |

### Probability (3)

| ID | Title / type | Evidence | Misconception | Prediction (correct) | Conceptual focus |
|---|---|---|---|---|---|
| `math.prob.base_rate` | "Base Rates & Bayes" / representational | 1% prior, 99% sensitivity, 5% false positive gives posterior 16.7%; most positives are false positives. | "Posterior equals sensitivity"; "The base rate can be ignored." | A positive is more likely false / true (false) | Base-rate neglect |
| `math.prob.test_tradeoff` | "Sensitivity vs False Positives" / conceptual | At a 5% prior, cutting false positives from 1% to 0.2% raises the posterior more than raising sensitivity from 70% to 90%. | "Higher sensitivity always wins"; "Lower false-positive rate always wins regardless of prior." | Which change helps more: +sensitivity / −false positives (−FP) | Trade-off arithmetic |
| `math.prob.sampling_convergence` | "Sampling Convergence" / procedural | 5,000 seeded draws converge on the marginal positive rate ≈ 5.9%. | "The observed rate equals the prior"; "More samples change the true rate." | Observed positive rate ≈ 1% / 5.9% / 99% (5.9%) | Law of large numbers |

### Ray Optics (3)

| ID | Title / type | Evidence | Misconception | Prediction (correct) | Conceptual focus |
|---|---|---|---|---|---|
| `sci.phys.thin_lens` | "Thin Lens: Object at 2f" / representational | `f = 10`, `do = 20` gives `di = 20`, `m = −1`: a real, inverted, same-size image at 2f. | "Image distance always equals object distance"; "Real images are upright." | Image at 2f is at f / 2f / infinity (2f) | Thin-lens equation |
| `sci.phys.magnifier` | "Magnifier: Object Inside f" / representational | `f = 10`, `do = 5` gives `di = −10`, `m = +2`: a virtual, upright, enlarged image. | "Convex lenses always make real images"; "Virtual images cannot be seen." | Image is real / virtual (virtual) | Virtual images |
| `sci.phys.diverging_lens` | "Diverging Lens" / representational | Concave `f = −10`, `do = 20` gives `di ≈ −6.67`, `m ≈ +0.333`. | "Concave lenses converge light"; "Negative image distance means no image." | Concave lens converges / diverges (diverges) | Signed focal length |

### Genetics (3)

| ID | Title / type | Evidence | Misconception | Prediction (correct) | Conceptual focus |
|---|---|---|---|---|---|
| `sci.bio.mendel_ratios` | "Mendel's 3:1 Ratio" / representational | `Aa × Aa` gives `AA, Aa, Aa, aa`; phenotype ratio 3:1; carrier probability among unaffected is 2/3. | "3:1 is the genotype ratio"; "Carrier probability is 1/2." | Phenotype ratio = 1:1 / 3:1 / 9:3:3:1 (3:1) | Genotype vs phenotype |
| `sci.bio.pedigree_recessive` | "Reading a Recessive Pedigree" / representational | Unaffected parents with an affected child, and multiple affected generations, fit autosomal recessive. | "An affected child means a parent must be affected"; "Dominant traits skip generations." | Unaffected parents + affected child = dominant / recessive (recessive) | Pedigree inference |
| `sci.bio.test_cross` | "The Test Cross" / procedural | `Aa × aa` gives 1:1 dominant:recessive and reveals the unknown parent's genotype. | "A test cross uses two heterozygotes"; "All offspring are carriers." | `Aa × aa` ratio = 3:1 / 1:1 (1:1) | Revealing genotype |

### Linear Algebra (3)

| ID | Title / type | Evidence | Misconception | Prediction (correct) | Conceptual focus |
|---|---|---|---|---|---|
| `math.linalg.shear` | "Shear: Area-Preserving Motion" / representational | `[[1,1],[0,1]]` fixes the x-axis, tilts the y-axis, and keeps determinant/area at 1. | "Shear changes area"; "Shear is a rotation." | Area unchanged / changed (unchanged) | Determinant as area |
| `math.linalg.rotation` | "90° Rotation" / representational | `[[0,−1],[1,0]]` has determinant 1, trace 0, and preserves the unit square's area. | "Rotation changes the determinant"; "Trace equals the rotation angle." | Determinant = 0 / 1 / −1 (1) | Orthogonal maps |
| `math.linalg.determinant_area` | "Determinant as Area Scale" / representational | `diag(2,3)` scales area by 6; a negative determinant also flips orientation. | "Determinant is always positive"; "Area scales by the sum of the entries." | `diag(2,3)` area scale = 5 / 6 / 36 (6) | Area and orientation |

### Digital Logic (3)

| ID | Title / type | Evidence | Misconception | Prediction (correct) | Conceptual focus |
|---|---|---|---|---|---|
| `cs.logic.xor_gates` | "Build XOR from AND/OR/NOT" / procedural | XOR = (A OR B) AND NOT(A AND B); the truth table matches difference. | "OR is XOR"; "XOR can be built with two gates." | XOR(1,1) = 0 / 1 (0) | Functional completeness |
| `cs.logic.half_adder` | "Half Adder from XOR + AND" / representational | Sum = XOR, carry = AND; 1 + 1 gives sum 0 carry 1. | "Carry is XOR"; "Sum is AND." | 1 + 1 = sum 0 carry 1 / sum 1 carry 1 (0,1) | Binary addition |
| `cs.logic.nand_xor` | "XOR from Four NANDs" / procedural | Four NAND gates implement XOR; NAND alone is functionally complete. | "NAND is not universal"; "XOR needs an AND gate." | NANDs needed = 1 / 2 / 4 (4) | Universal gates |

### Algorithms (3)

| ID | Title / type | Evidence | Misconception | Prediction (correct) | Conceptual focus |
|---|---|---|---|---|---|
| `cs.algo.binary_search` | "Binary Search on a Sorted Array" / procedural | Target 23 in the fixed 10-element array is found in ≤4 comparisons by halving the range. | "Binary search works on unsorted arrays"; "It scans every element." | Comparisons ≈ 1 / 4 / 10 (4) | Logarithmic search |
| `cs.algo.bubble_sort` | "Bubble Sort & Swap Counts" / procedural | The fixed 5-element array sorts in 4 swaps; one pass is not always enough. | "Bubble sort is O(n log n)"; "One pass always sorts." | Swaps = 2 / 4 / 10 (4) | Quadratic sorting |
| `cs.algo.bfs` | "Breadth-First Search" / procedural | BFS from A reaches E after visiting 5 nodes in fixed neighbour order. | "BFS uses a stack"; "BFS finds shortest weighted paths." | Visited nodes = 3 / 5 / 8 (5) | Queue-based traversal |

### SQL (3)

| ID | Title / type | Evidence | Misconception | Prediction (correct) | Conceptual focus |
|---|---|---|---|---|---|
| `cs.sql.filter_sort` | "Filter and Sort Rows" / procedural | `WHERE city = 'Berlin'` keeps 2 customers; `ORDER BY name` orders them. | "ORDER BY filters rows"; "WHERE runs after SELECT." | Berlin rows = 1 / 2 / 4 (2) | Clause order |
| `cs.sql.join` | "Join Customers, Orders, Products" / procedural | The three-table join returns 5 order rows with customer and product names. | "JOIN multiplies rows by the number of tables"; "Foreign keys are optional for joins." | Joined rows = 5 / 10 / 20 (5) | Relational keys |
| `cs.sql.group_having` | "Group and Filter Aggregates" / procedural | `GROUP BY category` with `HAVING SUM(quantity) >= 3` keeps electronics (4) and stationery (15). | "WHERE can filter aggregates"; "HAVING runs before GROUP BY." | Categories kept = 2 / 4 / 5 (2) | Aggregate filtering |

---

## Appendix G — New lab file inventory

Every new lab follows the same shape:

```
src/labs/<lab>/
  <lab>-logic.ts          # pure state, math, condition evaluator; no React/DOM
  <Lab>Lab.tsx            # component, controller, snapshot, accessible controls
  <fixtures>.ts           # only where needed (pedigree, graph, SQL schema)
  <lab>-worker.ts         # SQL only
tests/labs/<lab>.test.ts  # deterministic logic and condition vectors
src/labs/definitions/<lab>.ts
```

| Lab | Logic file | Component | Extra files |
|---|---|---|---|
| `chemistry-bench` | `chemistry-logic.ts` | `ChemistryBenchLab.tsx` | — |
| `probability-bayes` | `probability-logic.ts` | `ProbabilityBayesLab.tsx` | — |
| `ray-optics` | `optics-logic.ts` | `RayOpticsLab.tsx` | — |
| `genetics` | `genetics-logic.ts` | `GeneticsLab.tsx` | `pedigree.ts` |
| `linear-algebra` | `linear-logic.ts` | `LinearAlgebraLab.tsx` | — |
| `digital-logic` | `logic-lab-logic.ts` | `DigitalLogicLab.tsx` | — |
| `algorithms` | `algorithms-logic.ts` | `AlgorithmsLab.tsx` | `graph.ts` (optional; fixtures may live in logic) |
| `sql-query` | `sql-logic.ts` | `SqlQueryLab.tsx` | `schema.ts`, `sql-worker.ts` |

Wiring touchpoints per lab (all are required):

1. `src/curriculum/schema.ts` — add the ID to `LAB_IDS`.
2. `src/labs/definitions/<lab>.ts` — the definition.
3. `src/labs/definitions/index.ts` — add to the record and ordered list.
4. `src/labs/lab-components.tsx` — lazy import.
5. `firestore.rules` — `isValidCustomTopic` allowlist.
6. `src/curriculum/marble-adapter.ts` — keyword mapping before broad branches.
7. `src/curriculum/seed/topics.ts` — 3 topics.
8. `src/curriculum/seed/topics.ts` `RAW_EDGES` — 2 edges.
9. `tests/curriculum/dag.test.ts` — count.
10. `tests/labs/manifest.test.ts` — automatic, but run it.

---

## Appendix H — SQL security contract

The SQL lab is the only component that executes user-authored text. Its contract is deliberately narrow.

| Surface | Rule |
|---|---|
| Database | Fixed in-memory SQLite created from `schema.ts`; no user database, no file, no network. |
| Statement count | Exactly one statement. Reject `;` followed by non-whitespace or comments that hide a second statement. |
| Statement type | `SELECT` or `WITH` only, case-insensitive, after stripping leading comments/whitespace. Reject `INSERT`, `UPDATE`, `DELETE`, `CREATE`, `DROP`, `ALTER`, `PRAGMA`, `ATTACH`, `DETACH`, `VACUUM`, `LOAD_EXTENSION`. |
| Length | Query ≤ 2,000 characters. |
| Results | ≤ 500 rows and ≤ 20 columns; truncate and report `truncated: true` rather than throwing. |
| Runtime | Worker only; a 3-second watchdog terminates a runaway query and returns an error. |
| Type mapping | Values are normalized to JSON-safe `string | number | null | boolean`; `Uint8Array`/BLOB values are rejected or rendered as `[blob]`. |
| Error text | Shown in an `aria-live` region; never echoed into the AI prompt without truncation. |
| Network | The only request is the local WASM asset; no CDN, no telemetry. |
| Dependencies | `sql.js` loaded only by the worker; the app bundle never imports it directly. |
| Tests | Query analysis and result comparison run without WASM; worker behavior is a manual smoke check. |

---

## Appendix I — Effort and sequencing

Estimates assume one engineer familiar with the codebase. They are for planning, not commitments.

| Phase | Scope | Estimate |
|---|---|---|
| 0 | Manifest, lazy map, prompt derivation, prediction gate, conformance tests | 3–4 days |
| 1 | 28 topics, DAG edges, general-ink annotation control | 4–6 days |
| 2 | Chemistry, Probability, Optics, Genetics (4 labs, 12 topics) | 6–8 days |
| 3 | Linear Algebra, Digital Logic, Algorithms (3 labs, 9 topics) | 6–8 days |
| 4 | SQL (worker/WASM, 3 topics) | 4–6 days |
| **Total** | 16 labs, 63 topics | **23–32 days** |

Sequencing rule: never start a phase before the previous phase's exit criteria pass. Phase 0 is the only phase that may be reverted without losing content.

---

## Appendix J — Definition of done

The expansion is done when all of the following are true:

- [ ] 16 lab IDs exist in `LAB_IDS`, the definitions record, the lazy component map, the Firestore allowlist, and the Marble adapter.
- [ ] 63 seed topics parse against `TopicSchema` and every condition validates against its lab.
- [ ] Every new lab has deterministic logic tests with at least one true and one false vector per verb.
- [ ] Every new topic's assessment condition is reachable from a constructed state in a test.
- [ ] Every seed's initial config **fails** its assessment, and the documented learner action makes it pass.
- [ ] `tests/curriculum/seed-conditions.test.ts` covers every seed.
- [ ] The DAG has 63 nodes and zero cycles.
- [ ] The manifest suite proves prompt coverage and field-type consistency.
- [ ] The rules test iterates `LAB_IDS` and passes with all 16 IDs.
- [ ] `npm run typecheck`, `npm test`, and `npm run build` pass.
- [ ] The only new runtime dependency is `sql.js`; `@types/sql.js` is a dev dependency.
- [ ] The free/local AI path still works, and no lab except SQL's local WASM asset makes a network request.
- [ ] Every new lab passes keyboard-only and 360 px manual smoke checks.
- [ ] `security_spec.md` invariants are unchanged; the SQL contract in Appendix H is documented in the lab folder.

