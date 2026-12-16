# InkLab Lab Expansion — Design Spec (Maximum Coverage)

**Date:** 2026-12-16  
**Status:** Scope expanded 2026-12-16 at the user's direction to include all possible lab content. Implementation plan: [`../plans/2026-12-16-lab-expansion.md`](../plans/2026-12-16-lab-expansion.md). No application source has been changed yet.  
**Research basis:** [`docs/research/2026-12-16-lab-expansion-research.md`](../../research/2026-12-16-lab-expansion-research.md)  
**Related decisions:** [`roadmap_spec.md`](../../../roadmap_spec.md), [`security_spec.md`](../../../security_spec.md)

---

## 1. Goal and non-goals

### Goal

Turn InkLab from eight registered labs — only three of which have seed curriculum — into a fully seeded, prediction-first lab platform:

- **16 labs total:** the existing eight plus all eight research-recommended labs.
- **63 seed topics:** every domain lab has at least three topics; the existing labs grow from 11 to 39; the eight new labs add 24.
- **One new runtime dependency:** `sql.js`, lazy-loaded inside a Web Worker for the SQL lab only.
- **One shared interaction contract:** manifest-driven wiring, a reusable prediction gate, and deterministic condition vectors for every verb.
- **No required paid service:** all labs work offline, and the free/local AI path remains first-class.

### Non-goals

- No 3D engine, VR/AR, molecular 3D viewer, orbital mechanics, PID control, or full SPICE simulator.
- No server-side physics/chemistry simulator.
- No LLM-generated mastery decisions or LLM grader of record.
- No teacher/classroom dashboard, multiplayer, or content marketplace in this cycle.
- No rewrite of existing labs' interaction paradigms.
- No new Firestore collections or ownership changes.
- No live model calls in the default test suite.

---

## 2. Current state

| Lab | Component | Seed topics | New seeds in this cycle | Final |
|---|---|---|---|---|
| `python-trace` | Yes | 5 | 4 | 9 |
| `visual-math` | Yes | 3 | 3 | 6 |
| `physics-motion` | Yes | 3 | 3 | 6 |
| `electronics-circuit` | Yes | 0 | 4 | 4 |
| `stats-data` | Yes | 0 | 4 | 4 |
| `music-theory` | Yes | 0 | 4 | 4 |
| `economics-sim` | Yes | 0 | 4 | 4 |
| `general-ink` | Yes | 0 | 2 | 2 |
| `chemistry-bench` | New | — | 3 | 3 |
| `probability-bayes` | New | — | 3 | 3 |
| `ray-optics` | New | — | 3 | 3 |
| `genetics` | New | — | 3 | 3 |
| `linear-algebra` | New | — | 3 | 3 |
| `digital-logic` | New | — | 3 | 3 |
| `algorithms` | New | — | 3 | 3 |
| `sql-query` | New | — | 3 | 3 |
| **Total** | **16** | **11** | **52** | **63** |

`general-ink` remains the open-ended fallback but receives two low-stakes reflection and annotation topics so it is not an empty shell. Its lab gains an "Add observation" / "Remove observation" control in Phase 1 because `annotations_gte` is currently unreachable (the field is config-only).

### Cost of adding a lab today

A new lab currently requires coordinated edits in roughly twelve places: `LAB_IDS`, `LAB_METADATA`, `LAB_CONDITION_VERBS` plus the duplicated required-argument set, workspace imports/switch, tree short labels, DAG icons/labels, generate-topic prompt/schema, explain-beats commands, Marble defaults, seed topics, Firestore rules, and tests. Phase 0 removes that cost before the eight new labs are added.

### Constraints

- `TopicSchema.subject` is a fixed enum: `python | math | science | cs | general`. Chemistry, biology, and optics map to `science`; probability and linear algebra map to `math`; digital logic, algorithms, and SQL map to `cs`.
- Lab snapshots stay in the existing `structuredState` field. `security_spec.md` invariants are unchanged.
- `firestore.rules` is static text and cannot import TypeScript. Its lab allowlist is updated manually and guarded by a test that iterates `LAB_IDS`.
- The repository is not a git repository; changes remain files on disk.

---

## 3. Approaches considered

| Approach | Scope | Trade-off | Decision |
|---|---|---|---|
| **A. Maximum coverage, contract first** | Phase 0 manifest, Phase 1 fill existing labs, Phases 2–4 add all eight research labs, Phase 5 optional platform backlog | Largest scope, but every lab becomes seedable and the platform stops accumulating one-off wiring | **Selected** |
| B. Four-lab trim | Chemistry, Probability, Optics, Genetics only | Faster, but leaves Linear Algebra, Digital Logic, Algorithms, and SQL — all research-recommended — unbuilt | Superseded by the max-coverage directive |
| C. Labs first, refactor later | Build new labs with the current pattern | Visible progress sooner, but repeats brittle wiring eight times | Rejected |
| D. Content-only | Fill existing labs, no new labs | Cheapest, but leaves the core science and CS gaps uncovered | Folded into Phase 1 |

The max-coverage approach still respects the research report's effort ordering: contract, existing content, core science, CS/math, SQL (the only heavy dependency), then optional platform work.

---

## 4. Architecture

### 4.1 Source of truth

`LAB_IDS` stays in `src/curriculum/schema.ts` as the canonical tuple. A new pure-data module, `src/labs/definitions/` (one file per lab plus `types.ts` and `index.ts`), declares one `LabDefinition` per ID:

```ts
export interface ConditionVerbDefinition {
  name: string;
  requiresArg: boolean;
  /** Concrete, valid example atom for prompts and docs. */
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
  /** `internal` = the lab renders its own prediction card; `external` = workspace gate. */
  predictionGate: "internal" | "external";
  /** `main` = ordinary React lab; `worker` = owns a lazy Web Worker/WASM runtime. */
  runtime: "main" | "worker";
  configFields: Record<string, unknown>;
  commandFields: Record<string, unknown>;
  prompt: LabPromptDefinition;
}
```

`definitions/` uses **type-only** imports from `schema.ts` so server-side prompt code can import it without pulling in React or browser code. Only `sql-query` uses `runtime: "worker"`.

### 4.2 Derived catalogs

- `registry.ts` derives `LAB_METADATA` and `ALL_LAB_IDS` from `LAB_DEFINITIONS`.
- `condition-catalog.ts` derives `LAB_CONDITION_VERBS` and the required-argument set once at module load. Validation behavior is unchanged.
- `lab-components.tsx` owns a lazy component map. SQL is lazy-loaded like every other lab; its worker and WASM load only when the lab opens.
- `generate-topic.ts` merges every definition's `configFields` and composes the lab catalog from `prompt.config` / `prompt.verbs`.
- `explain-beats.ts` merges every definition's `commandFields` and composes the command list from `prompt.commands`.
- `marble-adapter.ts` reads defaults from the definition and maps chemistry, biology, optics, probability, linear algebra, logic, algorithms, and SQL keywords to the correct labs.
- `KnowledgeTreePage.tsx` and `KnowledgeDagGraph.tsx` read `shortLabel` from the manifest, fixing the current bug where every non-python/non-math lab displays "Physics".

### 4.3 Prediction gate

A shared `PredictionGate` renders `topic.predictionCheck` before labs that do not implement their own gate.

- `python-trace` keeps its internal card (`predictionGate: "internal"`); every other lab uses the external gate.
- The lab stays hidden until the learner submits a prediction. Feedback and the explanation are announced through `aria-live="polite"`, then the lab is revealed.
- The answer is ephemeral. No Firestore or mastery schema change.
- A later refactor can migrate `PythonTraceLab` to the shared gate.

### 4.4 Accessibility contract

Every lab must satisfy:

- Labeled `<input type="range">` or equivalent plus a numeric input for continuous values.
- A keyboard path for every drag interaction. No drag-only action.
- Minimum 24×24 CSS-pixel pointer targets (WCAG 2.2 SC 2.5.8).
- Visible focus indicator on every interactive control.
- `aria-live="polite"` summary of derived state.
- Status conveyed by text as well as color.
- `prefers-reduced-motion` respected; no essential information conveyed only by animation.
- Numeric readouts for all diagram-derived values.
- Tables for Punnett squares, truth tables, confusion matrices, and SQL results, with row/column headers.

### 4.5 Security boundaries

- No new network calls, server routes, collections, or secrets in any lab.
- Lab state remains ephemeral client state plus optional existing snapshots.
- New lab IDs are added to the static `firestore.rules` allowlist.
- `tests/firestore.rules.test.ts` iterates `LAB_IDS` so a missing rules update fails the suite.
- AI proposes validated actions and conditions only; it never mutates lab state directly.
- Generated-topic conditions are validated against the target lab before acceptance.
- SQL runs against a fixed, in-memory, read-only SQLite database inside a Worker. No user-provided database, no network, no filesystem. Only a single `SELECT` / `WITH` statement is accepted; query length, row count, and column count are capped.
- `security_spec.md` ownership and payload invariants are unchanged.

### 4.6 Data flow

```
Topic (seed or AI-generated)
  → LearnWorkspacePage selects labId
  → external PredictionGate (if configured)
  → lazy lab component (and, for SQL, lazy worker + WASM)
  → executeCommand(action, payload)
  → deterministic state + snapshot
  → checkCondition(assessmentCondition)
  → conceptual check
  → mastery record (existing)
```

The AI tutor reads the same snapshot and can emit `labCommand` actions through the existing validated path.

---

## 5. Lab portfolio and phase plan

### Portfolio

| Phase | Labs | New topics | Cumulative topics |
|---|---|---|---|
| 0 | Contract only | 0 | 11 |
| 1 | Existing eight | 28 | 39 |
| 2 | Chemistry, Probability, Optics, Genetics | 12 | 51 |
| 3 | Linear Algebra, Digital Logic, Algorithms | 9 | 60 |
| 4 | SQL Query | 3 | 63 |
| 5 | Optional platform backlog | 0 | 63 |

### Phase 0 — Lab contract and conformance (≈3–4 days)

Deliverables:

- `src/labs/definitions/` with `types.ts`, `index.ts`, and the eight current lab files.
- `src/labs/lab-components.tsx` with lazy imports.
- Manifest-derived registry, condition catalog, prompts, Marble defaults, tree labels, and DAG labels.
- Shared `PredictionGate`.
- `tests/labs/manifest.test.ts` and a rules test that iterates `LAB_IDS`.
- No behavior changes except the DAG label fix.

Exit criteria: existing 184 tests green; typecheck, test, and build pass; lab chunks split.

### Phase 1 — Fill the existing eight labs (≈4–6 days)

Add 28 topics:

| Lab | New topics |
|---|---|
| `python-trace` | Call stack, dict aliasing, recursion frames, list mutation |
| `visual-math` | Riemann sums, derivative tangent, derivative under vertical stretch |
| `physics-motion` | Collisions, collision energy loss, wave phase |
| `electronics-circuit` | Series/parallel, logic gates, series current, half adder |
| `stats-data` | Z-tail, regression/outliers, correlation strength, tail symmetry |
| `music-theory` | Intervals, progressions, triads, circle of fifths |
| `economics-sim` | Supply/demand, Nash, consumer surplus, dominant strategy |
| `general-ink` | Reflection, annotation and caption |

Each topic has evidence, misconceptions, 1–2 quick checks, a conceptual check, a prediction check where meaningful, a reachable assessment condition, and DAG edges. Exact topic IDs, conditions, and prediction prompts are in the implementation plan. Economics is the one existing lab that gains verbs (`consumer_surplus_lte`, `producer_surplus_lte`, `total_surplus_lte`) so the surplus lesson can require a decrease; every other existing lab uses its current verbs.

### Phase 2 — Core science labs (≈6–8 days)

#### Chemistry Bench — `chemistry-bench`

**Modes:** dilution, titration (strong acid/strong base only in v1).

**State:** mode, stock molarity/volume, final volume, analyte molarity/volume, titrant molarity, titrant added, indicator, step count.

**Derived:** diluted molarity, dilution factor, pH, equivalence volume, indicator color.

**Verbs:** `molarity_near`, `ph_near`, `ph_gte`, `ph_lte`, `equivalence_volume_near`, `titrant_added_near`, `indicator_is`, `dilution_factor_near`, `stock_molarity_near`, `analyte_molarity_near`.

**Seeds:** dilution/pH shift; titration equivalence; indicator choice.

**Honesty:** ideal solutions, complete dissociation, 25 °C, no activity coefficients, no weak acids or buffers. The assumptions are shown next to the readout.

#### Probability & Bayes — `probability-bayes`

**State:** prior, sensitivity, false positive, samples, seed, positives observed, observed rate, tree complete.

**Derived:** posterior, confusion matrix, marginal positive rate.

**Verbs:** `prior_near`, `prior_gte`, `prior_lte`, `sensitivity_near`, `false_positive_near`, `false_positive_lte`, `posterior_near`, `posterior_gte`, `samples_gte`, `observed_rate_near`, `tree_complete`.

**Seeds:** base-rate fallacy; test trade-off; sampling convergence.

**Determinism:** `mulberry32` seeded PRNG, fixed batches, 100,000-sample cap, no `Math.random`.

#### Ray Optics — `ray-optics`

**State:** lens type, focal length magnitude, object distance/height, rays visible.

**Derived:** signed focal length, image distance, magnification, image height, real/virtual, inverted/upright.

**Verbs:** `lens_type_is`, `focal_length_near`, `object_distance_near`, `image_distance_near`, `magnification_near`, `image_real_is`, `image_virtual_is`, `image_upright_is`.

**Seeds:** thin lens real image; magnifier; diverging lens.

#### Genetics — `genetics`

**Modes:** Punnett, pedigree (autosomal dominant/recessive only in v1).

**State:** mode, parent genotypes, Punnett cells, phenotype ratio, carrier probability, inheritance mode, affected count, annotations.

**Verbs:** `mode_is`, `parent1_is`, `parent2_is`, `punnett_complete`, `phenotype_ratio_near`, `carrier_probability_near`, `inheritance_mode_is`, `affected_count_gte`.

**Seeds:** Mendel ratios; autosomal-recessive pedigree; test cross.

**Determinism:** exact expected ratios, no random offspring.

### Phase 3 — CS and math labs (≈6–8 days)

#### Linear Algebra — `linear-algebra`

**State:** `m00`, `m01`, `m10`, `m11`, determinant, trace, unit-square area, basis independence, real-eigenvalue flag.

**Verbs:** `m00_near`–`m11_near`, `determinant_near`, `trace_near`, `unit_square_area_near`, `basis_independent`, `eigenvalue_real`, `composition_order_is`.

**Seeds:** shear; 90° rotation; determinant as area scaling.

**Rendering:** SVG grid and basis vectors, draggable with keyboard steppers. Determinant can be negative; the UI names orientation, not just color.

#### Digital Logic — `digital-logic`

**State:** gates, wires, inputs, outputs, truth table, gate count, depth, NAND-only flag.

**Verbs:** `implements_xor`, `implements_half_adder`, `nand_only`, `gate_count_lte`, `truth_table_complete`, `has_cycle`, `output_is`, `inputs_gte`.

**Seeds:** XOR from AND/OR/NOT; half adder; XOR from at most four NAND gates.

**V1 boundary:** two inputs, up to six gates, acyclic wiring only. The editor rejects combinational loops and announces the error. Gate placement and wiring have keyboard alternatives.

#### Algorithms — `algorithms`

**State:** algorithm, array, target, steps, comparisons, swaps, visited, found, complexity class.

**Verbs:** `algorithm_is`, `target_found`, `comparisons_lte`, `swaps_lte`, `array_sorted`, `visited_count_lte`, `complexity_is`, `steps_gte`. `complexity_is` uses the tokens `log_n`, `n_squared`, and `v_plus_e`; the UI displays `O(log n)`, `O(n²)`, and `O(V+E)`.

**Seeds:** binary search; bubble sort; breadth-first search.

**Determinism:** fixed arrays, seeded step traces, no timing-based animation; speed is a display setting only.

### Phase 4 — SQL Query Lab (≈4–6 days)

**Learner promise:** ask a question of data, write one query, and see why the result answers it.

**Runtime:** `sql.js` in a Web Worker, loading a fixed in-memory SQLite database with `customers`, `orders`, and `products`.

**State:** query, result rows, row count, columns, error, query count, uses join/group by/having/where/order by, select-star flag.

**Verbs:** `result_matches_expected`, `row_count_lte`, `columns_are`, `uses_join`, `uses_group_by`, `uses_having`, `uses_where`, `uses_order_by`, `no_select_star`, `query_count_lte`, `error_is`.

**Seeds:** filter and sort; join; group and having.

**Security:** fixed schema only; single statement; `SELECT`/`WITH` only; 2,000-character query cap; 500-row and 20-column result caps; no network, filesystem, or user database.

**Dependency:** this is the only new runtime dependency in the cycle. It is lazy-loaded and excluded from the initial bundle. If the WASM load fails, the lab shows a retry state and the rest of the app keeps working.

### Phase 5 — Optional platform backlog (not required for content completion)

Parked for a separate approval:

- Prediction-discrepancy logging (ephemeral first; Firestore later only with a rules change).
- Mastery-aware practice queue across the DAG.
- First-class accessibility preset.
- Deterministic AI co-pilot hint rubric and evals.
- Teacher/classroom layer, multiplayer, marketplace.

---

## 6. Supporting changes

### 6.1 Seed curriculum

Every new topic must pass `TopicSchema.parse`, `validateConditionForLab` for the assessment and every quick check, and `validateDagNoCycles` for the full graph. Existing labs use existing verbs; new labs ship their verbs with the lab.

Every seed must also prove that its **initial lab config does not satisfy its assessment**. A seed test builds the initial state through the lab's exported `createInitial<Lab>State(cfg)` factory, asserts the assessment is false, applies the documented learner actions, and asserts it is true. This prevents labs that derive a value straight from config (current, determinant, posterior, image distance, Nash cells, collision type) from opening already mastered.

### 6.2 Marble adapter

Extend `mapMarbleSubjectToLab`:

- Chemistry / chem → `chemistry-bench`.
- Biology / genetics / heredity → `genetics`.
- Optics keywords (`lens`, `optic`, `mirror`, `refraction`, `focal`) → `ray-optics`.
- Probability keywords (`probability`, `bayes`, `conditional`, `base rate`) → `probability-bayes`.
- Matrix keywords (`matrix`, `linear algebra`, `determinant`, `eigen`) → `linear-algebra`.
- Logic keywords (`logic gate`, `truth table`, `boolean`, `nand`) → `digital-logic`.
- Algorithm keywords (`algorithm`, `binary search`, `sorting`, `graph traversal`, `big-o`) → `algorithms`.
- SQL keywords (`sql`, `database`, `query`, `join`, `group by`) → `sql-query`.
- Existing mappings remain the fallback.

Evaluate topic-level keyword matches before broad math/physics/science/computing branches, or the new labs will never receive matching topics.

`mapMarbleSubject` continues to map chemistry, biology, and optics to `science`; probability and linear algebra to `math`; logic, algorithms, and SQL to `cs`.

### 6.3 AI prompts

- Generated-topic instruction includes every lab's config fields and verbs from the manifest.
- Explain-beats instruction includes every lab's command actions from the manifest.
- A prompt-eval test asserts every lab ID and verb appears and representative conditions are accepted.
- No live model call in the default suite.

### 6.4 Firestore rules

- Add the eight new lab IDs to the custom-topic `labId` allowlist inside `isValidCustomTopic`.
- Saved-lesson snapshots validate `labId` as a bounded string, not an allowlist; no change there.
- The rules test iterates `LAB_IDS`.

### 6.5 UI

- Subject tabs: All, Python, Math, Science, CS, General.
- Lab filter lists all labs from `ALL_LAB_IDS`.
- Tree card and DAG badge use `shortLabel`.
- New labs use the same shell and control patterns.
- SQL result grid uses a real table with headers, not a canvas.

### 6.6 Dependency policy

- One new runtime dependency: `sql.js`, plus `@types/sql.js` as a dev dependency. No other runtime dependencies. `mathjs` is already present but the new labs use pure functions instead.
- Every lab is lazy-loaded; SQL's worker/WASM is lazy on top of that.
- Compare the Vite build output before and after.

---

## 7. Testing and verification

### Deterministic tests

- `npm run typecheck`.
- `npm test`.
- `npm run build`.

### New test coverage

- `tests/labs/manifest.test.ts` — 16-lab manifest completeness and prompt coverage.
- `tests/labs/chemistry.test.ts`
- `tests/labs/probability.test.ts`
- `tests/labs/optics.test.ts`
- `tests/labs/genetics.test.ts`
- `tests/labs/linear-algebra.test.ts`
- `tests/labs/digital-logic.test.ts`
- `tests/labs/algorithms.test.ts`
- `tests/labs/sql-query.test.ts` — query analysis and expected fixtures; no WASM in the default suite.
- `tests/curriculum/dag.test.ts` — 63 topics, zero cycles.
- `tests/curriculum/marble-adapter.test.ts` — every new mapping.
- `tests/ai/prompt-eval.test.ts` — manifest-derived prompts.
- `tests/firestore.rules.test.ts` — every canonical lab ID allowlisted.

### Manual smoke checks

For every new lab: desktop and 360 px width, keyboard-only path, prediction gate, reduced motion, no console errors, free/local AI mode, and no network requests while interacting.

SQL additionally: WASM load failure shows a retry state; a non-`SELECT` statement is rejected with a clear message; row and query caps hold.

---

## 8. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Scope is large and stalls | Phases are independently shippable; Phase 0 and Phase 1 deliver value before any new lab. |
| Manifest refactor destabilizes existing labs | Behavior-preserving changes; existing suite gates each step; revert individual tasks if blocked. |
| Chemistry is mistaken for a full equilibrium solver | Label ideal strong acid/base assumptions; v1 excludes weak acids and buffers. |
| Probability sampling feels non-reproducible | Seeded PRNG, fixed batches, seed shown, sample cap. |
| Linear algebra sign/eigenvalue edge cases | Explicit matrix readouts, determinant sign explained, eigenvalue flag only for real eigenvalues. |
| Digital logic graph editor becomes a time sink | V1 caps inputs/gates and rejects cycles; keyboard placement is designed in from the start. |
| Algorithms overlap Python Trace | Focus on cost counters and complexity, not language execution. |
| SQL bundle size and sandboxing | Lazy worker + WASM, fixed read-only database, single-statement allowlist, caps, retry state. |
| Genetics conventions confuse learners | Autosomal only in v1; explicit genotype labels; text status alongside color. |
| Prompt drift | Prompts generated from the manifest; tests assert every lab and verb. |
| Scope creep into 3D/teacher/marketplace | Explicit defer list; Phase 5 requires separate approval. |

---

## 9. Deferred and do-not-build

**Deferred**

- Teacher/classroom layer, assignment links, read-only progress.
- Prediction-discrepancy history and analytics.
- Mastery-aware practice queue.
- Accessibility preset beyond the per-lab contract.
- Molecular 3D viewer, orbital mechanics, PID control, full SPICE.
- Multiplayer/collaboration, content marketplace.
- Live AI hint evals beyond the deterministic prompt suite.

**Do not build**

- Full 3D/Labster-style virtual labs.
- Server-side physics/chemistry simulator.
- LLM grader of record.
- VR/AR.

---

## 10. Acceptance criteria

The expansion is complete when:

1. All 16 labs are registered, lazy-loaded, and present in the tree, DAG, prompts, Marble adapter, and Firestore rules.
2. The seed curriculum has 63 topics; every domain lab has at least three, and `general-ink` has two.
3. Every new topic's assessment and quick-check conditions validate against its lab and have a reachable test vector.
4. Every seed's initial config fails its own assessment, so no topic opens already mastered.
5. The seed DAG has zero cycles and the expected topic count.
6. Every new lab has deterministic logic tests, condition-vector tests, and snapshot round-trip tests.
7. The manifest conformance suite passes; every prompt lists every lab and verb.
8. Every new lab passes a keyboard-only smoke test and a 360 px layout check.
9. `firestore.rules` allowlists all 16 IDs, and the rules test proves it.
10. `npm run typecheck`, `npm test`, and `npm run build` pass.
11. The only new runtime dependency is `sql.js`, lazy-loaded in a worker; all other labs are dependency-free.
12. The free/local AI path works, and no lab except SQL's local WASM load makes a network request.

---

## 11. Decision log

- **2026-12-16:** User approved the written spec and requested the implementation plan.
- **2026-12-16:** User directed the plan to include all possible content. Scope expanded from four new labs to all eight research-recommended labs, and from 31 to 63 seed topics. `sql.js` is accepted as the single new runtime dependency.
- **2026-12-16:** Linear Algebra, Digital Logic, Algorithms, and SQL moved from the defer list into the build; they are no longer modes of existing labs.
- **2026-12-16:** Correction pass before approval: seeds must not satisfy their own assessment on load; General Ink gains an annotation control; Physics, Electronics, Economics, Chemistry, Probability, Optics, Genetics, Linear Algebra, Digital Logic, and SQL seeds start below their target; a shared `seed-conditions` test enforces it.
- **2026-12-16:** Teacher/classroom, multiplayer, marketplace, 3D, VR/AR, SPICE, orbital mechanics, PID, and molecular viewers remain deferred.
