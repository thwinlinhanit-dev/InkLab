# InkLab Lab Expansion Plan

**Date:** 16 December 2026  
**Status:** Implemented — approved; Wave 1 (M0–M4) landed + verified 16 December 2026 (§13), Wave 2 (M5: Linear Algebra + Genetics) landed + verified 16 December 2026 (§14), seed content expansion (62 topics) verified 16 December 2026 (§15), full portfolio (Digital Logic, Algorithms, SQL Query — 16 labs / 79 topics) verified 16 December 2026 (§16)  
**Scope:** Expand InkLab from 8 to 16 deterministic labs (originally planned as 13; Digital Logic, Algorithms, and SQL Query were added under the "i want all topics" request), harden the lab platform so future labs are cheaper and safer, and make existing labs discoverable in the default curriculum.  
**Inputs:** `roadmap_spec.md`, `security_spec.md`, the current codebase, the research report at `docs/research/2026-12-16-lab-expansion-research.md`, and primary-source verification performed 16 December 2026. Research citations are in §12.  
**Verification baseline (run 16 Dec 2026):** `npx tsc --noEmit` clean; `npx vitest run` = 22 files / 184 tests passed; built main JS chunk = 2,287.2 KB raw. Workspace is not a git repository.

---

## 1. Recommendation

Adopt a **platform-lite + focused Wave 1** strategy:

1. **Harden four platform seams first** (shared condition parser, lab manifests/single source of truth, lazy-loaded labs, shared prediction gate + accessibility baseline).
2. **Backfill seed topics** for the 4 existing labs that currently have none (`electronics-circuit`, `stats-data`, `music-theory`, `economics-sim`), and relabel navigation.
3. **Ship three new labs in Wave 1:**
   - **Chemistry Bench** (`chemistry-bench`) — dilution, strong acid/base pH, strong/strong titration.
   - **Ray Optics Bench** (`ray-optics`) — thin lenses, principal rays, real/virtual images, screen focusing.
   - **Probability & Bayes Studio** (`probability-bayes`) — Bayes tree/update and deterministic seeded simulation.
4. **Gate Wave 2 on Wave 1 passing its acceptance checks:** Linear Algebra Transform Lab and Genetics & Pedigree Lab are the next two candidates.
5. **Do not build:** a separate Digital Logic lab (duplicates `electronics-circuit`), SQL Query Lab (defer; heavy WASM dependency), Algorithms (overlaps Python Trace), 3D/molecular viewers, server-side simulation, or an LLM grader of record.

**Why this order:** Chemistry is the largest uncovered core-science domain; optics is small, exact, and visually immediate; probability/Bayes is under-covered and has a strong predictable misconception (base-rate neglect). All three need **no new runtime dependency**, fit InkLab's deterministic condition-based mastery model, and reuse existing React/SVG/TS patterns. Estimates below are inferences, not measured team velocity.

### Effort estimate (inference)

| Milestone | Deliverable | Relative effort |
|---|---|---|
| M0 | Platform hardening (manifest, shared parser, lazy loading, prediction gate, guard tests) | 2–4 dev-days |
| M1 | Seed-topic backfill (4 existing labs), nav labels, prompt/rules alignment | 1–2 dev-days |
| M2 | Chemistry Bench + 3 seed topics + tests + integration | 4–6 dev-days |
| M3 | Ray Optics Bench + 2 seed topics + tests + integration | 2–4 dev-days |
| M4 | Probability & Bayes Studio + 2 seed topics + tests + integration | 3–4 dev-days |
| M5 | Wave 2: Linear Algebra + Genetics (only after Wave 1 gates pass) | 6–10 dev-days |

Wave 1 total (M0–M4): roughly **12–20 dev-days** (inference).

---

## 2. Research synthesis

### 2.1 Learning-science implications for the lab shell
- **Sims are for concepts, not equipment skill.** PhET's research says simulations are more effective for conceptual understanding, while hands-on labs cover equipment skills that sims do not replace. InkLab should state what each lab can certify and avoid claiming lab-bench competence. [R1]
- **Prediction before observation + explanation on discrepancy.** InkLab already has `predictionCheck`, `conceptualCheck`, and two-stage mastery. Make prediction a reusable gate for all labs, and keep conceptual micro-checks as the second mastery stage. The evidence for predict–observe–explain is heterogeneous, so treat this as a design heuristic to validate, not a proven InkLab effect. [R2]
- **Multiple representations + implicit scaffolding.** Pair every visual with symbolic/numeric state; let learners explore before consolidating. PhET's design process uses think-aloud interviews (4–6 students per sim) and implicit scaffolding. [R1]
- **Accessibility is part of the model.** WCAG 2.2 requires a simple pointer alternative for dragging (SC 2.5.7), minimum 24×24 CSS px targets (SC 2.5.8), non-color-only encoding, and status messages. Canvas/SVG labs must expose equivalent numeric/keyboard controls and a screen-reader summary from the snapshot. [R3]

### 2.2 Competitive position
PhET/GeoGebra/Desmos/Gizmos/Labster win on content breadth and classroom orchestration; AI study modes commoditize explanation. InkLab's defensible position is an **inspectable deterministic record of what the learner did** plus verifiable mastery. Do not chase 3D or content volume.

### 2.3 Primary-source model checks
- **Chemistry:** `M = mol solute / L solution`; dilution `C1V1 = C2V2`; `pH = −log[H3O+]`, `pOH = −log[OH−]`, `pH + pOH = 14.00` at 25 °C; strong acids/bases assume complete dissociation. [R4][R5]
- **Ray optics:** thin-lens equation and `m = hi/ho = −di/do`; ray-tracing rules and image formation. [R6]
- **Genetics (Wave 2):** monohybrid F2 ratio ≈ 3:1; probability laws underpin Punnett-square predictions. [R7]
- **Probability reference:** Seeing Theory is archived for reference, leaving room for a maintained interactive. [R8]
- **Logic design demand:** Nand2Tetris is taught at 400+ institutions, but InkLab already has logic gates and a truth table in `electronics-circuit`; extend that lab instead of adding a duplicate. [R9]
- **SQL dependency:** `sql.js@1.17.0` is MIT but 31.7 MB unpacked across builds and needs a WASM worker/offline-cache story; defer. [R10]

### 2.4 Portfolio and platform gaps found in the codebase
1. **Four existing labs are not in the seed curriculum.** `electronics-circuit`, `stats-data`, `music-theory`, and `economics-sim` have metadata, UI, and tests, but zero seed topics. The Knowledge Tree only shows seed + custom topics, so most learners never see them.
2. **Condition evaluation is inconsistent.** Each lab reimplements `split("&&")` / `split("||")`; `visual-math` does not evaluate `||` or parentheses even though `validateConditionForLab` accepts them. AI-generated or seeded compound conditions can validate but fail at runtime.
3. **All labs are eagerly bundled.** The main entry chunk is 2.29 MB raw because `LearnWorkspacePage` imports every lab statically. Every new lab would grow the initial load.
4. **Prediction gating is python-trace-only.** `predictionCheck` exists in the schema, prompt, and PythonTraceLab, but not in the workspace shell or any seed topic.
5. **Lab metadata is spread across 6+ files** (schema enum, registry, condition catalog, Marble defaults, generate-topic prompt, explain-beats prompt, Firestore rules, Knowledge Tree labels, Learn page switch). Adding a lab today is easy to do incompletely.
6. **Research-report correction:** `digital-logic` in the existing report duplicates the current electronics lab; drop it from the shortlist.

---

## 3. Approaches considered

| Approach | What it means | Trade-offs | Verdict |
|---|---|---|---|
| **A. Breadth-first: all 8 shortlisted labs** | Build chemistry, optics, probability, linear algebra, digital logic, genetics, algorithms, SQL in one push | Fastest portfolio count, but duplicates logic, adds SQL/WASM complexity, multiplies integration drift across 8+ files, and spreads content thin | Reject |
| **B. Platform-first only** | Fix parser/lazy loading/manifests/a11y and defer labs | Best long-term foundation, but delays visible learner value and leaves domain gaps | Reject as standalone |
| **C. Hybrid platform-lite + Wave 1 (recommended)** | Do M0–M1 first, then Chemistry, Ray Optics, Probability & Bayes; keep Wave 2 gated | Small visible scope, no new runtime deps, fixes current bugs, makes future labs cheap; slower than A on logo count | **Recommend** |

---

## 4. Architecture and contracts (M0)

### 4.1 Lab manifest as the single source of truth
Create `LabManifest` entries (in `src/labs/registry.ts` or a new `src/labs/manifests.ts` re-exported by registry) with:
- identity: `id`, `name`, `shortLabel`, `tagline`, `primarySubject`
- interaction surface: `modes`, `defaultConfig`, `supportedActions`
- mastery surface: `conditionVerbs` (with `requiresArg` metadata), `defaultAssessmentCondition`, `defaultQuickChecks`
- AI surface: `topicPromptGuidance` (for `generate-topic.ts`) and `commandPromptGuidance` (for `explain-beats.ts`)

Derive or keep as compatibility views:
- `LAB_METADATA`, `ALL_LAB_IDS`, `labShortLabel`
- `LAB_CONDITION_VERBS` and arg-requirement validation in `src/labs/condition-catalog.ts`
- `getMarbleLabDefaults` (remove the per-lab switch)
- lab sections of `GENERATE_TOPIC_SYSTEM_INSTRUCTION` and the command guide in `EXPLAIN_SYSTEM_INSTRUCTION`

Add a guard test that asserts every `LabId` has a manifest, every manifest has non-empty actions/verbs/defaults, and every manifest prompt guide appears in the generated prompt strings.

### 4.2 Shared condition expression parser
Create `src/labs/condition-expression.ts`:
- Grammar: `expr := or`; `or := and ("||" and)*`; `and := primary ("&&" primary)*`; `primary := "(" expr ")" | atom`.
- `atom` is `verb` or `verb:arg`; args keep commas/spaces/brackets intact.
- Exports `parseConditionExpression` (AST + structured errors) and `evaluateConditionExpression(ast, evaluateAtom)`.
- `validateConditionForLab` uses the same parser; labs provide only an atom evaluator, not their own boolean splitter.
- Migrate all 8 existing labs; fixes `visual-math` OR/parentheses and keeps `python-trace`'s `A || B && C` precedence. Add tests for precedence, parentheses, malformed input, AND existing seed conditions.

### 4.3 Lazy-load labs
- In `LearnWorkspacePage.tsx`, replace 8 static lab imports with `React.lazy(() => import(...).then(m => ({ default: m.XLab })))`, rendered inside `Suspense` with a lightweight skeleton.
- New labs use the same map by `topic.labId`.
- Acceptance: `vite build` output has a separate chunk for each lab; entry chunk contains no lab component code and no longer grows per lab. Record before/after sizes (baseline 2,287.2 KB raw).

### 4.4 Shared prediction gate and mastery loop
- Extract the prediction UI from `PythonTraceLab.tsx` into a reusable `PredictionGate` used by the workspace shell for any topic with `predictionCheck`.
- Keep Python Trace's auto-run after prediction; pass an `unlocked` signal to the lab. Prediction answers are per-topic UI state, not persisted.
- The loop for new seed topics becomes: **prediction card → manipulate → snapshot strip → actionable feedback → conceptual check → mastery**. No change to server-owned credits or mastery evidence fields.

### 4.5 Accessibility and snapshot contract
Every new lab must:
- expose a numeric input or keyboard stepper for every draggable/slider value (WCAG 2.5.7);
- use targets ≥ 24×24 CSS px (WCAG 2.5.8);
- never encode meaning with color alone (labels, patterns, or annotations alongside color);
- announce key result changes via `aria-live="polite"` and expose a table/text equivalent for charts/trees;
- respect `prefers-reduced-motion` for animations;
- sanitize `restore_snapshot` through the same `createInitial*` bounds/clamps used for topic config;
- emit a concise `summaryText` plus bounded `structuredState` for AI and screen readers.

### 4.6 Security and data invariants (unchanged)
- No new client-writable Firestore collections or fields; no client ledger/profile balance writes.
- Shared snapshots/replays keep existing size bounds and stripping rules (`background_image`, data URLs, secrets, etc.).
- Custom-topic `labId` allowlist in `firestore.rules` must include every `LAB_IDS` entry; update `security_spec.md` wording from "all eight labs" to "all labs in `LAB_IDS`".
- All new simulation math runs client-side; no learner data leaves the browser except existing bounded explanation/AI requests.
- `firebase-blueprint.json` uses a generic bounded `labId` string; no change needed unless a bounded enum is introduced.

### 4.7 Test guardrails
- Replace hard-coded lab lists in `tests/firestore.rules.test.ts` and `tests/curriculum/marble-adapter.test.ts` with `LAB_IDS` imports; parse the `firestore.rules` labId array and compare sets so forgetting rules fails CI.
- `tests/curriculum/dag.test.ts`: update expected seed count (11 → 22 after M1–M4) and assert DAG validity; assert every seed topic's `assessmentCondition` passes `validateConditionForLab`.
- Add prompt-coverage test: every manifest id appears in generate-topic prompt, command guide, and JSON schema enum (`server.ts` already derives `preferredLabId` from `LAB_IDS`).
- `server/explanation-cache.ts` hashes `EXPLAIN_SYSTEM_INSTRUCTION` and schema into the prompt version, so cache invalidation is automatic; add/keep a test confirming prompt change changes version.

---

## 5. Wave 1 lab specifications

Every Wave 1 lab ships with: pure `*-logic.ts` (state, model, command reducer/types, snapshot/summary helpers, condition atom evaluator), accessible `*Lab.tsx` (SVG/HTML, no drag-only path), logic tests with positive+negative vectors for every condition verb, seed topics, registry/manifest entry, prompt entries, Marble defaults/mapping, rules allowlist update, and roadmap/security updates when landed.

### 5.1 Chemistry Bench — `chemistry-bench` (subject: `science`)

**Learner promise:** Predict and verify how concentration and pH change when pouring, diluting, and titrating ideal strong acid/base solutions.

**Model scope (honest assumptions shown in UI):** ideal aqueous solutions at 25 °C, complete dissociation, no activity coefficients, no weak-acid/buffer equilibrium, no precipitation. UI labels the model as "ideal strong acid/base".

**Modes:**
1. `dilution` — stock molarity `M1`, stock volume `V1`, final volume `V2` (clamped `V2 ≥ V1 > 0`): `C2 = M1·V1/V2`, dilution factor `V2/V1`; moles of solute stay constant.
2. `ph` — solution kind `strong-acid | strong-base`, molarity `C ∈ [0.001, 1.0]`; acid `pH = −log10(C)`; base `pOH = −log10(C)`, `pH = 14 − pOH`.
3. `titration` — strong acid analyte (`Ca`, `Va`) titrated with strong base (`Cb`, added `Vb`); equivalence volume `Veq = Ca·Va/Cb`; before equivalence `[H+] = (Ca·Va − Cb·Vb)/(Va + Vb)` and `pH = −log10([H+])`, clamped to ≤ 7.00; after equivalence `[OH−] = (Cb·Vb − Ca·Va)/(Va + Vb)`, `pOH = −log10([OH−])`, `pH = 14 − pOH`, clamped to ≥ 7.00; at molar equality (`|Ca·Va − Cb·Vb| ≤ 1e-9 mmol`) pH = 7.00 and `equivalence_reached` is true. Clamping keeps the ideal model from reporting an acidic solution as basic (or vice versa) near equivalence; water autoionization curvature is not modeled. Plot the pH curve vs `Vb`.

**Core interactions:** beaker/particle-density view with concentration readout; sliders + numeric inputs; `acid/base/neutral` badges (not color-only); pH scale with marker; titration curve with 0.1 mL slider and fine numeric/stepper input (0.01 mL precision) so exact equivalence at 25.00 mL is reachable; "at equivalence" indicator; reset. Do not add a one-click "jump to equivalence" button that bypasses the learner's prediction.

**State (snapshot):** `mode`, `stockMolarity`, `stockVolumeMl`, `finalVolumeMl`, `solutionKind`, `phMolarity`, `analyteMolarity`, `analyteVolumeMl`, `titrantMolarity`, `titrantVolumeMl`, `stepCount`; snapshot derived summary includes `molarity`, `dilutionFactor`, `ph`, `poh`, `equivalenceVolumeMl`, `molesSolute`. Derived values are mode-scoped: `molarity` is final diluted concentration in `dilution`, `phMolarity` in `ph`, and analyte molarity in `titration`; `ph`/`poh`/`solution_kind_is` apply in `ph` and `titration`; `dilutionFactor` applies in `dilution`; `equivalenceVolumeMl`/`titrant_volume_near`/`equivalence_reached` apply in `titration`. Conditions whose value is undefined for the current mode evaluate false.

**Commands:** `set_mode {mode}`, `set_stock_molarity {molarity}`, `set_stock_volume {volumeMl}`, `set_final_volume {volumeMl}`, `set_solution_kind {kind}`, `set_ph_molarity {molarity}`, `set_analyte_molarity {molarity}`, `set_analyte_volume {volumeMl}`, `set_titrant_molarity {molarity}`, `set_titrant_volume {volumeMl}`, `restore_snapshot`.

**Condition verbs:** `mode_is`, `solution_kind_is`, `molarity_near`, `molarity_gte`, `molarity_lte`, `dilution_factor_gte`, `ph_near`, `ph_gte`, `ph_lte`, `titrant_volume_near`, `equivalence_reached`.

**Seed topics (3):**
| id / slug | Initial config → task | Condition | Prereq |
|---|---|---|---|
| `chem.solutions.dilution` / `dilution-molarity` | `mode:"dilution"`, stock 2.00 M / 25.0 mL, final volume 25.0 mL → dilute to 500.0 mL | `mode_is:dilution&&molarity_near:0.100,0.003&&dilution_factor_gte:19` | soft ← `math.alg.linear_slope` (proportional reasoning) |
| `chem.acids.strong_ph` / `strong-acid-ph` | `mode:"ph"`, `solutionKind:"strong-acid"`, 0.100 M → set 0.010 M and predict pH | `mode_is:ph&&solution_kind_is:strong-acid&&ph_near:2.00,0.05` | hard ← `chem.solutions.dilution` |
| `chem.acids.titration` / `strong-base-titration` | `mode:"titration"`, 25.0 mL 0.100 M acid, 0.100 M base, 0 mL added → add titrant to equivalence | `mode_is:titration&&equivalence_reached&&ph_near:7.00,0.20` | hard ← `chem.acids.strong_ph` |

Each topic includes a `predictionCheck` (e.g., concentration after 20× dilution; pH of 0.01 M vs 0.1 M acid; pH at equivalence) and a deterministic multiple-choice `conceptualCheck` targeting moles-conserved and logarithmic-pH misconceptions.

**Test vectors:** 2.00 M × 25/500 = 0.100 M, factor 20; 0.01 M acid pH 2.00; 0.01 M base pH 12.00; titration pH 1.00 at 0 mL, ≈1.477 at 12.5 mL, ≈4.70 at 24.99 mL, 7.00 at 25.0 mL, ≈9.30 at 25.01 mL, ≈12.363 at 40.0 mL; bounds (`V2 < V1` clamps), snapshot restore; every verb true and false case.

---

### 5.2 Ray Optics Bench — `ray-optics` (subject: `science`)

**Learner promise:** Predict where an image forms and whether it is real/virtual and inverted/upright, then check the ray diagram against the thin-lens equation.

**Model scope:** paraxial thin lens only (no thick lens, spherical aberration, or mirrors in Wave 1). Sign convention shown in UI: `f > 0` converging, `f < 0` diverging; object distance `do > 0`; `1/f = 1/do + 1/di`; `di > 0` real on opposite side, `di < 0` virtual on same side; `m = −di/do`; `m < 0` inverted.

**Core interactions:** lens type toggle; sliders + numeric inputs for focal length (`|f| ∈ [5, 30] cm`), object distance `do ∈ [2, 80] cm`, object height `ho ∈ [1, 10] cm`, screen distance `∈ [0, 80] cm`; toggle principal rays; object/screen drag with keyboard/numeric alternatives; "focus screen" button; SVG ray diagram (solid real rays, dashed virtual extensions) + image arrow; live readouts.

**Derived state:** `imageDistanceCm | null` (null at infinity when `|do − f| < 1e-9`), `magnification`, `imageHeightCm`, `imageReal`, `imageInverted`, `imageMagnified`, `imageAtInfinity`, `screenFocused` (`imageReal && |screenDistance − di| ≤ 0.5 cm`).

**State (snapshot):** `lensType`, `focalLengthCm`, `objectDistanceCm`, `objectHeightCm`, `screenDistanceCm`, `raysVisible`; summary includes computed image properties and "image at infinity" edge case.

**Commands:** `set_lens_type {lensType}`, `set_focal_length {focalLengthCm}`, `set_object_distance {objectDistanceCm}`, `set_object_height {objectHeightCm}`, `set_screen_distance {screenDistanceCm}`, `set_rays_visible {visible}`, `restore_snapshot`.

**Condition verbs:** `lens_type_is`, `focal_length_near`, `object_distance_near`, `image_distance_near`, `magnification_near`, `image_real_is`, `image_inverted_is`, `image_magnified_is`, `screen_focused`, `rays_visible_is`. (At infinity, all image-distance/magnification/real/inverted/screen conditions evaluate false.)

**Seed topics (2):**
| id / slug | Initial config → task | Condition | Prereq |
|---|---|---|---|
| `phys.optics.thin_lens` / `thin-lens-image-formation` | convex, f = 10 cm, `objectDistanceCm` 30 cm, `objectHeightCm` 4 cm, screen at 15 cm → move object to 20 cm and focus screen at the image | `lens_type_is:convex&&image_distance_near:20,1&&magnification_near:-1,0.1&&image_real_is:true&&screen_focused` | soft ← `math.trig.unit_circle` (ray geometry) |
| `phys.optics.magnifier` / `magnifying-glass-virtual-image` | convex, f = 10 cm, do 20 cm, ho 4 cm, screen at 20 cm → move object to 5 cm (inside focal point) | `lens_type_is:convex&&object_distance_near:5,0.2&&image_distance_near:-10,1&&magnification_near:2,0.1&&image_real_is:false` | hard ← `phys.optics.thin_lens` |

Prediction checks ask for image distance/type before moving sliders; conceptual checks target "image forms at the focal point" and "virtual images are always upright/real images can be projected" misconceptions.

**Test vectors:** f=10, do=20 → di=20, m=−1, real inverted same size; f=10, do=5 → di=−10, m=+2 virtual upright magnified; f=10, do=30 → di=15, m=−0.5 real inverted reduced; f=−10, do=20 → di≈−6.667, m≈+0.333 virtual upright; do=f → infinity flag; screen focus tolerance; bounds/clamping; snapshot restore; every verb positive/negative.

---

### 5.3 Probability & Bayes Studio — `probability-bayes` (subject: `math`)

**Learner promise:** Build base-rate intuition by comparing the theoretical Bayes posterior with deterministic simulated frequencies.

**Model scope:** binary hypothesis `D` vs `¬D`, test `+` vs `−`; probability inputs bounded `[0,1]`, `samples` integer `[0,10000]`, `seed` integer in a fixed range (e.g. `[0, 2^31−1]`), with safe denominators (if all positive probability is zero, posterior = 0 and UI shows "no positive tests possible"; if a simulated run has zero positives, `observedPosterior` is reported as 0 and flagged as "no positive tests observed"). Simulation uses a seeded PRNG (`mulberry32` or similar) — never `Math.random()`.

**Modes:**
1. `bayes` — prior `P(D)`, sensitivity `P(+|D)`, false-positive rate `P(+|¬D)`; compute all four joint outcomes, `P(+) = sens·prior + fpr·(1−prior)`, `P(D|+) = sens·prior / P(+)`.
2. `simulation` — same parameters plus `samples ∈ [0, 10000]` and integer `seed`; deterministic sequence of simulated individuals; compute `observedPositiveRate` and empirical `observedPosterior`; optionally natural-frequency icon array (1,000 icons).

**Core interactions:** sliders + numeric inputs; probability tree with the four joint branches labeled; 10×10 (or icon) frequency grid; confusion matrix table; "Run simulation" / "Reset seed"; compare theoretical vs observed; a text/table alternative to every visual.

**State (snapshot):** `mode`, `prior`, `sensitivity`, `falsePositive`, `samples`, `seed`; snapshot derived fields include `posterior`, `positiveRate`, joint outcomes, `observedPositiveRate`, `observedPosterior`. Simulation selection is a pure function of `(seed, samples, prior, sensitivity, falsePositive)` so snapshot restore is reproducible.

**Commands:** `set_mode {mode}`, `set_prior {prior}`, `set_sensitivity {sensitivity}`, `set_false_positive {falsePositive}`, `set_samples {samples}`, `set_seed {seed}`, `run_simulation {samples?}`, `reset_simulation`, `restore_snapshot`.

**Condition verbs:** `mode_is`, `prior_near`, `sensitivity_near`, `false_positive_near`, `posterior_near`, `posterior_gte`, `posterior_lte`, `positive_rate_near`, `samples_gte`, `samples_lte`, `observed_positive_rate_near`, `observed_posterior_near`. Simulation-only verbs (`observed_*`) evaluate false in `bayes` mode. Do **not** include an always-true `tree_complete` verb; `tree_complete` from the research report is replaced by learner outcome conditions.

**Seed topics (2):**
| id / slug | Initial config → task | Condition | Prereq |
|---|---|---|---|
| `math.prob.bayes_rare` / `bayes-rare-disease` | `mode:"bayes"`, prior 0.10, sensitivity 0.90, FPR 0.20 → set 1% prevalence, 99% sensitivity, 5% false positives | `mode_is:bayes&&posterior_near:0.167,0.01` | none |
| `math.prob.simulation_convergence` / `bayes-simulation-convergence` | `mode:"simulation"`, prior 0.01, sensitivity 0.99, FPR 0.05, `samples:0`, `seed:42` → run ≥500 samples and compare observed positive rate (~5.9%) with theory | `mode_is:simulation&&samples_gte:500&&observed_positive_rate_near:0.059,0.015` | soft ← `math.prob.bayes_rare` |

The tolerance for the simulation seed topic must be finalized against the deterministic test vector during implementation (no near-flaky tight tolerance). Prediction checks ask for the posterior / why most positives are false positives; conceptual checks target base-rate neglect and "sensitivity equals posterior".

**Test vectors:** prior 0.01, sens 0.99, fpr 0.05 → posterior `1/6 ≈ 0.1667`, `P(+) = 0.0594`; prior 0.1, sens 0.9, fpr 0.2 → posterior 1/3; seeded simulation counts are exact snapshots for fixed seed/samples; 0-sample and 0-positive-denominator edge cases; bounds/clamping; snapshot restore; every verb positive/negative.

---

## 6. Seed-topic backfill and navigation (M1)

Add one seeded topic per orphan specialized lab so the default Knowledge Tree exposes every specialized lab (general-ink remains the fallback studio), and update `tests/curriculum/dag.test.ts` count to 22 after Wave 1:

| id / slug | Lab | Initial config | Assessment condition |
|---|---|---|---|
| `elec.dc.ohm_law` / `ohm-law-series-circuit` | `electronics-circuit` | `mode:"dc"`, voltage 9, r1 10, r2 20, r3 30, topology `"parallel"`, switch closed (switching to series gives R = r1 + r2 = 30 Ω in the current solver) | `topology_is:series&&current_near:0.3,0.02&&switch_closed` |
| `stats.normal.empirical_tail` / `normal-z-score-tail` | `stats-data` | `mode:"normal"`, mu 0, sigma 1, z 0 | `z_near:1.96,0.05&&right_tail_lte:0.05` |
| `music.intervals.perfect_fifth` / `perfect-fifth-ear-training` | `music-theory` | `selectedNote:"C4"`, `selectedKey:"C"` | `interval_semitones:7&&has_notes` |
| `econ.markets.supply_demand` / `supply-demand-equilibrium` | `economics-sim` | `mode:"supply-demand"`, shifts 0 | `mode_is:supply-demand&&demand_shift_gte:10&&price_gte:24` |

Navigation changes:
- Rename subject tabs to reflect the expanded portfolio: **Python**, **Math & Data**, **Science**, **CS & Logic**, **General & Arts**.
- Derive `labShortLabel` and lab filter labels from manifests; remove hard-coded switches.
- Update `KnowledgeTreePage` builder copy ("any Python, Math, or Physics concept") to mention all 11 labs.
- Add Marble mappings: chemistry/domain terms → `chemistry-bench`; optics/light/lens → `ray-optics`; probability/Bayes → `probability-bayes`; circuits/electricity in Science → `electronics-circuit` (fix current physics fallback); keep mechanics → `physics-motion`; everything else → `general-ink`. Add tests for each.

---

## 7. Integration checklist for every new lab

| File / area | Change |
|---|---|
| `src/curriculum/schema.ts` | Add `LabId` to `LAB_IDS` (Zod enum + `server.ts` preferredLabId follow automatically) |
| `src/labs/registry.ts` / manifests | Add manifest: metadata, actions, verbs, defaults, prompt guides |
| `src/labs/condition-catalog.ts` | Derive verbs/arg rules from manifest; no hard-coded giant arg set |
| `src/labs/<lab>/<name>-logic.ts` + `tests/labs/<name>.test.ts` | Pure deterministic model, reducer/command handling, atom evaluator, snapshot/summary, tests |
| `src/labs/<lab>/<Name>Lab.tsx` | Accessible UI using numeric inputs + sliders/SVG; implements `LabController` |
| `src/pages/LearnWorkspacePage.tsx` | Lazy import + `Suspense` + switch case |
| `src/pages/KnowledgeTreePage.tsx` | Manifest labels; subject tabs |
| `src/ai/prompts/generate-topic.ts` | Prompt section from manifest guidance; condition validation already calls catalog |
| `src/ai/prompts/explain-beats.ts` | Command guide from manifest; JSON schema already uses lab-independent labCommand |
| `src/ai/prompt-eval.ts` / `tests/ai/` | Add static eval cases for new labs; prompt-coverage guard |
| `src/curriculum/seed/topics.ts` | Add seed topics and dependencies (DAG remains acyclic) |
| `src/curriculum/marble-adapter.ts` + test | Defaults from manifest; mapping tests |
| `firestore.rules` + `tests/firestore.rules.test.ts` | Add lab IDs to `isValidCustomTopic` allowlist; test derived from `LAB_IDS` |
| `security_spec.md` / `roadmap_spec.md` | Update "all labs" wording and implement status once landed |
| `src/labs/condition-expression.ts` + tests | Shared parser used by all labs |

Not needed unless schema changes: `firebase-blueprint.json` (generic labId string), server routes, credit math, share projection logic. No new runtime dependency in Wave 1.

---

## 8. Verification and acceptance gates

### Required commands after each milestone
```sh
npm run typecheck
npm test
npm run build
```
Baseline: 22 test files / 184 tests pass; `tsc` clean; main bundle 2,287.2 KB raw.

### Automated gates
- Shared parser tests: `A || B && C` = `A || (B && C)`, parentheses, malformed expressions, unknown verbs, existing seed conditions, all lab evaluators migrated.
- Registry/manifest/catalog/schema/rules/Marble/prompt coverage guards pass.
- Every new condition verb has at least one true and one false golden test; every new lab has deterministic edge/bounds/snapshot-restore tests.
- Seed DAG: 22 topics after Wave 1, zero cycles, every `assessmentCondition` and quick check validates; all 10 specialized labs (every lab except the general-ink fallback) have ≥1 seed topic.
- Prompt eval deterministic suite covers new labs; live model evals remain opt-in (`RUN_LIVE_PROMPT_EVALS=1`) and are not part of default tests.
- **Build check:** Vite output shows separate lazy chunks for all labs; entry chunk does not include lab components; before/after sizes recorded.

### Manual acceptance (per new lab)
- Complete at least one seed topic end-to-end using keyboard only (including numeric input alternative for every drag/slider).
- Screen-reader-oriented check: `aria-live` result updates, chart/tree has table/text alternative, color is not the only cue, targets ≥ 24×24 px.
- Preview Guided Sketch and ask a sample question: lab snapshot summary is accurate and AI command application stays within bounds.
- Save/replay and share projection do not leak or restore out-of-bounds state.
- No console errors; reduced-motion check for animated elements.

### Definition of done for Wave 1
11 labs registered with manifests; 22 seed topics (including backfill, covering all 10 specialized labs); shared parser in all labs; lazy-loaded lab chunks; shared prediction gate exercised by new seed topics; rules/security/catalog/prompt/Marble guards green; all checks pass.

---

## 9. Sequencing, risks, and mitigations

### Sequence
1. **M0 — Platform seams:** manifest + shared parser + lazy loading + prediction gate + guard tests. Exit: all 184+ tests pass; main chunk excludes labs; parser tests green.
2. **M1 — Content backfill & navigation:** 4 existing-lab seed topics, subject tabs/labels, Marble mapping, rules/prompt alignment. Exit: every existing specialized lab appears in the default tree (general-ink stays fallback); DAG valid.
3. **M2 — Chemistry Bench:** logic + tests → UI → integration → seed topics. Exit: chemistry acceptance + manual gates.
4. **M3 — Ray Optics Bench:** same.
5. **M4 — Probability & Bayes Studio:** same.
6. **M5 — Wave 2 (gated):** Linear Algebra Transform Lab, Genetics & Pedigree Lab. Only start after Wave 1 release checks and a short usage/content review.

### Risk register
| Risk | Impact | Mitigation |
|---|---|---|
| Scientific overclaim (e.g., pH model applied to weak acids, lens model outside paraxial regime) | Learners get wrong mental models | State ideal assumptions in UI; limit inputs/ranges; cite OpenStax formulas; label as ideal model in snapshot summary; move weak acids/mirrors to deferred backlog |
| Shared parser migration changes legacy condition behavior | Existing mastery checks break | Preserve atom semantics (`python-trace` whitespace normalization stays); add regression tests against all 11 existing seed conditions + 184 tests |
| Metadata/prompt/rules drift | AI generates invalid lab/condition or custom topics rejected | Manifest single source + generated prompt fragments + guard tests parsing `firestore.rules` list |
| Eager bundle regression | Slow mobile first load | React.lazy + Suspense; build-output check; no new runtime deps in Wave 1 |
| Accessibility regressions in SVG/canvas labs | Learners cannot use drag-only interactions | Numeric inputs/keyboard steppers from day one; WCAG 2.5.7/2.5.8 checklist; table alternatives; manual keyboard pass per lab |
| Simulation non-determinism (Probability) | Flaky mastery or tests | Seeded pure PRNG only; no `Math.random()`; golden count snapshots; outcome tolerances validated by tests |
| New lab content thin or unlearnable | Labs exist but unused | Seed topics with prediction + conceptual checks; 4 orphan labs backfilled; Wave 2 gated on Wave 1 review |
| No git repository | Cannot commit or roll back slices | Recorded; recommend `git init` before implementation; otherwise keep small slices and backups |

---

## 10. Deferred / not building

| Item | Decision | Reason |
|---|---|---|
| Separate Digital Logic Lab | **Do not build as new lab** | Duplicates `electronics-circuit` logic gates/half-adder/truth table; later extend that lab with full adder, NAND-only synthesis, depth/gate-count conditions |
| SQL Query Lab (`sql.js`) | **Defer** | New WASM runtime, 31.7 MB unpacked package across builds, worker/SW/caching and SQL-sandbox considerations; revisit if data literacy becomes a stated priority |
| Algorithms & Data Structures Lab | **Defer** | Overlaps Python Trace; revisit if CS track expands |
| Linear Algebra Transform Lab / Genetics & Pedigree Lab | **Wave 2 candidates** | Strong fit, no new deps; start after Wave 1 review |
| Chemistry extras (weak acid Ka, buffers, precipitation, redox) | **Defer** | Requires equilibrium solver or empirical data; keep Wave 1 ideal strong-acid/base model honest |
| Optics mirrors / thick lenses / wave optics | **Defer** | Thin lens covers core image-formation misconceptions cheaply |
| 3D / molecular viewers (`3Dmol`, RDKit), VR/AR | **Do not build** | Cost, accessibility, mobile performance; PhET evidence supports 2D conceptual sims |
| Server-side simulation, LLM grader of record, multiplayer, marketplace | **Do not build** | Violates browser-only deterministic trust boundary or distracts from mastery loop |

---

## 11. Open decisions for the user

1. **Wave 1 scope:** approve the 3-lab Wave 1 + backfill + platform plan, or cut to 2 labs (Chemistry + Ray Optics) and defer Probability & Bayes? Recommended: 3 labs as specified.
2. **SQL/data literacy:** is SQL a strategic product requirement? Default: defer.
3. **Audience priority:** self-learners vs classroom teachers? Default assumption for this plan is self-learners; classroom assignment/progress features are not included.
4. **Implementation start:** once approved, start with M0 (platform seams) before any new lab UI. Recommend initializing git before implementation since the workspace currently has no repo.

---

## 12. Sources

**Internal:** `roadmap_spec.md`; `security_spec.md`; `src/labs/registry.ts`; `src/labs/condition-catalog.ts`; `src/curriculum/schema.ts`; `src/curriculum/seed/topics.ts`; `src/pages/LearnWorkspacePage.tsx`; `src/pages/KnowledgeTreePage.tsx`; `src/ai/prompts/generate-topic.ts`; `src/ai/prompts/explain-beats.ts`; `src/curriculum/marble-adapter.ts`; `firestore.rules`; `tests/firestore.rules.test.ts`; `tests/curriculum/marble-adapter.test.ts`; `tests/curriculum/dag.test.ts`; `server/explanation-cache.ts`; `docs/research/2026-12-16-lab-expansion-research.md` (full 66-source bibliography and competitive teardown).

**Web sources verified 16 December 2026:**
- [R1] PhET Interactive Simulations — Research: https://phet.colorado.edu/en/research
- [R2] Nantsou et al., Predict–Observe–Explain in Science Education: A Narrative Review (2026), via research report ref. [16]: https://www.mdpi.com/2673-8392/6/11/242
- [R3] W3C, Web Content Accessibility Guidelines (WCAG) 2.2: https://www.w3.org/TR/WCAG22/ ; Understanding SC 2.5.7 Dragging Movements: https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html
- [R4] OpenStax, Chemistry 2e §3.3 Molarity: https://openstax.org/books/chemistry-2e/pages/3-3-molarity
- [R5] OpenStax, Chemistry 2e §14.2 pH and pOH: https://openstax.org/books/chemistry-2e/pages/14-2-ph-and-poh
- [R6] OpenStax, College Physics 2e §25.6 Image Formation by Lenses: https://openstax.org/books/college-physics-2e/pages/25-6-image-formation-by-lenses
- [R7] OpenStax, Biology 2e §12.1 Mendel's Experiments and the Laws of Probability: https://openstax.org/books/biology-2e/pages/12-1-mendels-experiments-and-the-laws-of-probability
- [R8] Seeing Theory (archived): https://seeing-theory.brown.edu/
- [R9] Nand2Tetris: https://www.nand2tetris.org/
- [R10] sql.js npm metadata (`1.17.0`, MIT, unpackedSize 31,669,184): https://registry.npmjs.org/sql.js/latest
- [R11] Research report references for active learning, prediction, cognitive load, and competitive teardown: `docs/research/2026-12-16-lab-expansion-research.md` §10 (66 sources).

---

## 13. Implementation outcome (16 December 2026)

The user approved the recommended decisions ("ok proceed it with the best decision"): 3-lab Wave 1, 4-topic backfill, platform hardening, SQL deferred, self-learner audience. M0–M4 are complete.

### Delivered
- **Platform (M0):** shared condition parser `src/labs/condition-expression.ts` used by all 11 labs; manifest single source of truth `src/labs/manifests.ts`; `React.lazy` + `Suspense` lab loading in `LearnWorkspacePage`; shared `PredictionGate` + `LabControls` (`NumericSlider`/stepper, `ToggleGroup`); prompt-coverage and cache prompt-version guards.
- **Backfill & navigation (M1):** seed topics for `electronics-circuit`, `stats-data`, `music-theory`, `economics-sim`; subject tabs renamed; manifest-derived labels; builder copy; Marble mappings; `firestore.rules` allowlist + `security_spec.md` updated to all 11 `LAB_IDS`.
- **New labs (M2–M4):**
  - `chemistry-bench` — ideal dilution, strong acid/base pH, strong/strong titration; accessible beaker/pH-scale/titration-curve views with text tables and assumptions note; 3 seed topics.
  - `ray-optics` — paraxial thin lens, real/virtual images, magnification, infinity edge case, ±0.5 cm screen focus; ray diagram + table; 2 seed topics.
  - `probability-bayes` — Bayes tree, 10×10 frequency grid, confusion matrix, deterministic seeded `mulberry32` simulation; 2 seed topics.
- **Seed DAG:** 22 topics / 15 dependency edges / 0 cycles; all 10 specialized labs covered; `general-ink` has no seed topic; every assessment and quick-check condition validates, and target states for all 11 new/backfilled topics are proven reachable in `tests/labs/seed-satisfiability.test.ts`.

### Verification results
- `npx tsc --noEmit` — clean.
- `npx vitest run` — **30 test files / 233 tests passed** (baseline: 22 / 184), including server-render UI smoke tests for every new lab mode, PredictionGate unlock states, disabled-when-locked controls, aria-live regions, tables/chart alternatives, and edge cases (virtual/infinity optics, zero-positive Bayes/simulation).
- `npm run build` — succeeds with separate lazy chunks for all 11 labs:
  - Entry JS `dist/assets/index-C-gG-aVi.js` **1,578.70 KB raw** (gzip 429.52 KB) vs baseline 2,287.2 KB raw.
  - ChemistryBenchLab 26.37 KB, RayOpticsLab 18.62 KB, ProbabilityBayesLab 30.92 KB raw.
- Accessibility polish: checkbox target enlarged to 24×24 CSS px; Suspense spinner and locked-lab wrapper respect `prefers-reduced-motion`.
- No new runtime dependencies added (`package.json` unchanged); SQL stays deferred; Wave 2 (Linear Algebra Transform Lab, Genetics & Pedigree Lab) remains gated on usage/content review.

### Notes / deviations
- Interactive labs were verified via deterministic logic tests, server-render UI/accessibility smoke tests, source review, typecheck, tests, and production build; live browser keyboard/screen-reader acceptance remains a release-checklist step for a browser session.
- `.npm-cache/` was accidentally tracked in the baseline commit; it is now ignored in `.gitignore`.

---

## 14. Wave 2 implementation outcome (16 December 2026)

The user requested continuation ("continue implementation"), so the gated Wave 2 candidates from §5.4 and §5.6 of the research report were implemented using the same contracts and patterns as Wave 1.

### Delivered
- **Linear Algebra Transform Lab (`linear-algebra`):**
  - Pure logic in `src/labs/linear-algebra/linear-algebra-logic.ts`: clamped 2×2 M/N matrix entries, determinant, trace, unit-square area (`|det|`), basis independence, discriminant-based real eigenvalue detection and eigendirection helper, MN/NM composition products, `restore_snapshot` sanitization via `createInitialLinearAlgebraState`.
  - Condition verbs: `mode_is` (transform/compose), `m00_near`–`m11_near`, `determinant_near`, `trace_near`, `unit_square_area_near`, `basis_independent`, `eigenvalue_real`, `composition_order_is` (compose-mode scoped).
  - Accessible `LinearAlgebraLab.tsx`: SVG plane with transformed unit square/basis vectors/eigenvector lines and text description, matrix/property tables, numeric range + exact numeric inputs, composition controls, reduced-motion classes, `aria-live` result, locked gating.
- **Genetics & Pedigree Lab (`genetics`):**
  - Pure logic in `src/labs/genetics/genetics-logic.ts`: AA/Aa/aa monohybrid Punnett squares, 3:1 dominant:recessive phenotype ratio, unaffected-sibling carrier probability (2/3 for Aa × Aa recessive), deterministic seeded mulberry32 offspring simulation, autosomal recessive/dominant complete-dominance models, pedigree hypothesis identification, clamped restore snapshots.
  - Condition verbs: `mode_is` (punnett/pedigree), `parent1_is`, `parent2_is`, `punnett_complete`, `phenotype_ratio_near`, `carrier_probability_near`, `inheritance_mode_is`, `affected_count_gte` (punnett-mode scoped).
  - Accessible `GeneticsLab.tsx`: Punnett square SVG + genotype/probability table, seeded offspring bar + counts table, pedigree SVG + individual evidence table, numeric sliders/steppers, `aria-live` result, locked gating, and an explicit scope note limiting to single-gene autosomal complete-dominance traits (sex-linked traits deferred).
- **Integration:** both IDs added to `LAB_IDS` (13 labs), manifests/prompts/command guides/JSON payload schemas, lazy `LearnWorkspacePage` switch cases, Marble subject mappings (`linear-algebra`, `genetics`), and `firestore.rules` allowlist.
- **Seed curriculum:** added `math.linalg.shear`, `math.linalg.eigenvalues`, `bio.genetics.punnett_monohybrid`, `bio.genetics.pedigree_recessive` with prediction + multiple-choice conceptual checks and 4 dependency edges. Seed DAG is now **26 topics / 19 edges / 0 cycles**, covering all 12 specialized labs (`general-ink` remains fallback); every assessment/quick-check validates and new targets are proven reachable.

### Verification results
- `npm run typecheck` — clean.
- `npm test` — **32 test files / 256 tests passed** (new `linear-algebra-logic.test.ts`, `genetics-logic.test.ts`; updated seed satisfiability, DAG, Marble mapping, prompt-eval static cases, and UI render/accessibility smoke tests).
- `npm run build` — succeeds with separate lazy chunks for all 13 labs:
  - Entry JS **1,596.95 KB raw** (gzip 434.98 KB), baseline 2,287.2 KB raw.
  - LinearAlgebraLab 18.35 KB raw; GeneticsLab 28.38 KB raw.
- No new runtime dependencies added (`package.json` unchanged); SQL remains deferred.

### Notes / deviations
- Genetics model deliberately supports only autosomal recessive and autosomal dominant complete-dominance traits; sex-linked traits were not added to avoid genotype-convention ambiguity and are documented out of scope in UI/prompts.
- Pedigree mode presents a fixed autosomal-recessive-evidence family tree (two unaffected parents with an affected child) for hypothesis selection; condition checks compare the selected hypothesis.

---

## 15. Seed content expansion outcome (16 December 2026)

The user requested "add more topic as possible as", so 36 additional seed topics (3 per specialized lab across all 12 specialized labs) were authored using existing deterministic condition verbs, with no new runtime dependencies or schema changes.

### Delivered
- **Seed curriculum:** 36 new topics appended to `src/curriculum/seed/topics.ts` with `predictionCheck`, multiple-choice `conceptualCheck`, `quickChecks`, evidence, misconceptions, and 36 dependency edges. Each new topic starts unmet and has a proven reachable target:
  - Python Trace: `py.lists.copy_method`, `py.loops.range_sum`, `py.functions.call_frame` (reached during deterministic fallback traces).
  - Visual Math: `math.calc.riemann_sum`, `math.calc.tangent_slope`, `math.circle.radius_scaling`.
  - Physics: `sci.phys.elastic_collision`, `sci.phys.inelastic_collision`, `sci.phys.oblique_collision_2d`.
  - Electronics: `elec.dc.parallel_current`, `elec.dc.closed_switch`, `elec.logic.half_adder`.
  - Stats: `stats.normal.empirical_rule_68`, `stats.normal.shifted_normal`, `stats.regression.least_squares`.
  - Music: `music.triads.major_triad`, `music.triads.minor_triad`, `music.progressions.i_iv_v_i`.
  - Economics: `econ.markets.demand_increase`, `econ.markets.supply_increase`, `econ.games.prisoners_dilemma`.
  - Chemistry: `chem.acids.strong_base_ph`, `chem.solutions.dilution_factor_20`, `chem.titration.equivalence_point`.
  - Ray Optics: `phys.optics.concave_virtual`, `phys.optics.magnified_real_image`, `phys.optics.object_at_focus`.
  - Probability: `math.prob.base_rate_neglect`, `math.prob.high_specificity`, `math.prob.simulation_posterior`.
  - Linear Algebra: `math.linalg.rotation_90`, `math.linalg.projection_rank1`, `math.linalg.composition_order`.
  - Genetics: `bio.genetics.testcross_heterozygote`, `bio.genetics.autosomal_dominant_cross`, `bio.genetics.simulated_offspring`.
- **Seed DAG:** now **62 topics / 55 edges / 0 cycles**; all 12 specialized labs have ≥ 4 seed topics; `general-ink` remains fallback (0 seed topics). Every assessment condition and quick check validates.
- **Tests:** `tests/curriculum/dag.test.ts` counts updated (62/55, ≥ 4 per specialized lab, all 51 topics with prediction/conceptual checks listed); `tests/labs/seed-satisfiability.test.ts` proves 33 config-target topics initial-false/target-true plus 3 Python trace topics reachable; `tests/ai/prompt-eval.test.ts` evaluates all 51 topics with prediction + conceptual checks.

### Verification results
- `npm run typecheck` — clean.
- `npm test` — **32 test files / 258 tests passed**.
- `npm run build` — succeeds with 13 separate lazy lab chunks; entry JS 1,688.59 KB raw (458.49 KB gzip).
- No new runtime dependencies added; SQL remains deferred.

---

## 16. Full portfolio outcome (16 December 2026)

The user requested "i want all topics", so the three previously deferred labs (Digital Logic, Algorithms, SQL Query) were implemented along with 9 seed topics for them, the 2 `general-ink` seed topics that were previously left empty, and 6 additional backfill topics for existing labs (3 CS/logic, 3 stats) so every lab in the 16-lab portfolio carries seed content. This is the only phase that adds a runtime dependency.

### Delivered
- **Digital Logic Lab (`digital-logic`):**
  - Pure logic in `src/labs/digital-logic/logic-lab-logic.ts`: AND/OR/NOT/NAND gates, max 6 gates with inputs A/B, truth-table derivation, cycle/unknown-source/duplicate-id/over-capacity validation, presets (`or_only`, `xor_no_carry`, `nand_xor_redundant`), reference XOR (OR/NAND/NOT/AND and 4-NAND variants) and half-adder checks, `truth_table_complete` via learner verification.
  - Condition verbs: `implements_xor`, `implements_half_adder`, `nand_only`, `gate_count_lte`, `truth_table_complete`, `has_cycle`, `output_is`, `inputs_gte`.
  - Accessible `DigitalLogicLab.tsx`: gate palette, input toggles, wire selects, gate slot selects, truth-table table, live status/error region, reduced-motion-safe controls, locked gating, scope note.
- **Algorithms Lab (`algorithms`):**
  - Pure logic in `src/labs/algorithms/algorithms-logic.ts`: deterministic `binary_search` (fixed sorted 10-element array, target 23 found in 3 comparisons ≤ 4), `bubble_sort` (fixed 5-element array, 4 swaps), and `bfs` (fixed 5-node graph A→E, 5 visits), step/run/reset, complexity display tokens (`O(log n)`, `O(n²)`, `O(V+E)`), array length clamped to 32.
  - Condition verbs: `algorithm_is`, `target_found`, `comparisons_lte`, `swaps_lte`, `array_sorted` (bubble sort only), `visited_count_lte` (BFS only), `complexity_is` (`log_n`/`n_squared`/`v_plus_e`), `steps_gte`.
  - Accessible `AlgorithmsLab.tsx`: algorithm select, inputs, step/run/reset, counters, trace summary table, live status, locked gating, scope note.
- **SQL Query Lab (`sql-query`):** the only lab with a new runtime dependency (`sql.js` ^1.17.0 MIT; `@types/sql.js` dev).
  - `schema.ts`: fixed `customers`, `products`, `orders` schema and deterministic seed rows; limits (2000 chars, 500 rows, 20 columns, 3 s watchdog); error token mapping.
  - `sql-logic.ts`: literal/comment-aware `analyzeQuery`, state init/edit/result application, expected-result fixtures (`cs.sql.filter_sort` ordered, `cs.sql.join` ordered, `cs.sql.group_having` order-insensitive), normalized result comparison, eleven verbs: `result_matches_expected`, `row_count_lte`, `columns_are`, `uses_join`, `uses_group_by`, `uses_having`, `uses_where`, `uses_order_by`, `no_select_star`, `query_count_lte`, `error_is`. No SQL execution or WASM import in this module.
  - `sql-worker.ts`: lazy `sql.js` WASM via Vite `?url`, one `SELECT`/`WITH` statement only, forbidden-keyword rejection, length/row/column caps, structured errors, watchdog timeout; only this file imports `sql.js`.
  - Accessible `SqlQueryLab.tsx`: schema browser with sample rows, SQL textarea, Run/Reset buttons, clause flags, result table, expected-vs-actual diff, query counter, `aria-live` error/result region, worker lifecycle with Retry on failure and no auto-execution of the starter query; locked gating, scope note.
- **Integration:** all three IDs added to `LAB_IDS` (16 labs), manifests + generate/explain prompt blocks + JSON payload schemas, lazy `LearnWorkspacePage` switch cases, Marble mappings (logic gate/truth table/boolean/nand → `digital-logic`, algorithm/binary search/sorting/graph traversal/big-o → `algorithms`, sql/database/query/join/group by → `sql-query`, evaluated before broad computing/math/physics branches), and `firestore.rules` custom-topic allowlist.
- **Seed curriculum:** 15 new topics appended with `predictionCheck`, multiple-choice `conceptualCheck`, `quickChecks`, evidence, misconceptions, and 12 dependency edges:
  - Digital logic: `cs.logic.xor_gates`, `cs.logic.half_adder`, `cs.logic.nand_xor`, `cs.logic.truth_table_full`.
  - Algorithms: `cs.algo.binary_search`, `cs.algo.bubble_sort`, `cs.algo.bfs`, `cs.algo.complexity_tokens`.
  - SQL: `cs.sql.filter_sort`, `cs.sql.join`, `cs.sql.group_having`, `cs.sql.having_vs_where`.
  - General Ink: `gen.reflection.own_words`, `gen.annotation.image`.
  - Stats: `stats.regression.outlier_effect`, `stats.regression.correlation_strength`, `stats.normal.tail_symmetry`.
  - Seed DAG is now **79 topics / 67 edges / 0 cycles**; every specialized lab has ≥ 3 seed topics (most ≥ 4) and `general-ink` has 2 seed topics. Every assessment and quick-check condition validates against its manifest.
- **Tests:** added `tests/labs/digital-logic.test.ts`, `tests/labs/algorithms.test.ts`, `tests/labs/sql-query.test.ts` (including true/false vectors for every new verb, unsorted binary-search rejection, cycle detection, result order sensitivity, SQL analysis ignoring literals/comments, error tokens, no WASM import in the default suite); extended `tests/labs/seed-satisfiability.test.ts` with initial-false/target-true proofs for all 15 new topics; updated `dag.test.ts` (79/67, 15 specialized labs ≥ 3, general-ink = 2), `prompt-eval.test.ts` (68 topics with prediction+conceptual checks), `marble-adapter.test.ts` (new CS mappings), and `lab-ui-smoke.test.tsx` (SSR + locked-control assertions for the three new labs).

### Verification results
- `npm run typecheck` — clean.
- `npm test` — **35 test files / 291 tests passed**.
- `npm run build` — succeeds with 16 lazy lab chunks plus separate `sql-worker` (61.07 KB) and `sql-wasm` (688.28 KB raw, 340.69 KB gzip) assets; entry JS 1,718.39 KB raw (467.24 KB gzip). `sql.js` is the only new runtime dependency and is loaded only by the SQL worker; `@types/sql.js` is a dev dependency.
- No changes to `security_spec.md` invariants; SQL security contract is documented in Appendix H of `docs/superpowers/plans/2026-12-16-lab-expansion.md`.
