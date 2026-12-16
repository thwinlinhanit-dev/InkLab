# Progress Log — InkLab Lab Expansion

## 2026-12-16
- Inspected workspace and specs; found docs/research/2026-12-16-lab-expansion-research.md already present (66 sources).
- Noted repo is not a git repository, so no commits are possible.
- Created planning files.
- Verified baseline: `npx tsc --noEmit` clean; `npx vitest run` = 22 files / 184 tests passed; main JS chunk 2,287.2 KB raw.
- Audited integration points: condition evaluators inconsistent (`visual-math` OR/parens), all labs eagerly imported, prediction gate only in PythonTraceLab, seed topics cover only 3 of 8 labs, lab lists duplicated in rules/tests/prompts/Marble adapter.
- Verified primary sources: PhET research; W3C WCAG 2.2 SC 2.5.7/2.5.8; OpenStax Chemistry 2e molarity/dilution and pH/pOH; OpenStax College Physics 2e thin lenses; OpenStax Biology 2e Mendelian ratios; Seeing Theory (archived); Nand2Tetris; npm sql.js metadata.
- Portfolio corrections: drop standalone digital-logic (duplicates electronics-circuit); defer SQL (sql.js 1.17.0 is MIT but 31.67 MB unpacked plus WASM/worker/SW burden), algorithms, and 3D; keep linear-algebra and genetics as gated Wave 2.
- Wrote docs/plans/2026-12-16-lab-expansion-plan.md: platform-lite + 3-lab Wave 1 (chemistry-bench, ray-optics, probability-bayes) + 4-topic backfill; detailed modes, state, commands, verbs, seed topics, test vectors, integration checklist, gates, risks, open decisions, sources.
- Self-review corrections: distinguished general-ink fallback from 10 specialized labs; fixed electronics series-solver note (r1+r2=30Ω); added mode-scoped condition semantics; added initial configs for new seed topics; corrected titration model to accurate strong/strong pH with clamping and exact-equivalence flag; added `screen_focused` to thin-lens condition; fixed citation section reference and stray placeholder.
- No application source files modified. Plan awaits approval before implementation.

## 2026-12-16 — Implementation (approved: "ok proceed it with the best decision")
- Baseline committed locally as `b27b35c chore: baseline before lab expansion`.
- M0 platform seams:
  - Added shared condition expression parser (`src/labs/condition-expression.ts`) with `||` lower precedence than `&&`, parentheses, atom-arg preservation, safe false on malformed input; migrated all existing lab evaluators.
  - Added manifest single source of truth (`src/labs/manifests.ts`) for all 11 labs driving registry, `LAB_CONDITION_VERBS`, Marble defaults, generate-topic blocks, and explain command guide.
  - Replaced static lab imports in `LearnWorkspacePage.tsx` with `React.lazy` + `Suspense`; extracted shared `PredictionGate` and `LabControls` (`NumericSlider` + 36px steppers, `ToggleGroup`).
- M1 backfill/navigation:
  - Added 4 seed topics for orphan labs (`elec.dc.ohm_law`, `stats.normal.empirical_tail`, `music.intervals.perfect_fifth`, `econ.markets.supply_demand`), subject tabs renamed, labels derived from manifests, builder copy updated, Marble mappings extended (chemistry/optics/probability/circuits), rules allowlist + security spec updated to 11 labs.
- M2 Chemistry Bench (`chemistry-bench`): ideal dilution/pH/strong-strong titration logic, mode-scoped conditions, accessible UI with numeric inputs, SVG + readings tables, `aria-live` result and equivalence status; 3 seed topics with prediction/conceptual checks.
- M3 Ray Optics Bench (`ray-optics`): paraxial thin lens, infinity edge case, screen focus ±0.5 cm, ray diagram with text table alternative, focus-screen control, signed focal normalization; 2 seed topics.
- M4 Probability & Bayes Studio (`probability-bayes`): Bayes tree + 10×10 frequency grid + confusion matrix; deterministic mulberry32 seeded simulation; bounds/clamps; 2 seed topics.
- Final seed DAG: 22 topics / 15 edges / 0 cycles; every assessment condition + quick check validates; all 10 specialized labs have ≥1 seed topic, general-ink remains fallback.
- Verification:
  - `npx tsc --noEmit` clean.
  - `npx vitest run` = 29 files / 229 tests passed (new: condition-expression, parser migration, manifest catalog, chemistry/optics/probability logic, seed satisfiability, prompt-eval static cases, cache prompt-version test).
  - `npm run build` succeeded: 11 separate lab chunks; entry JS 1,578.64 KB raw (gzip 429.50 KB), down from baseline 2,287.2 KB raw; new lab chunks: ChemistryBenchLab 26.37 KB, RayOpticsLab 18.62 KB, ProbabilityBayesLab 30.92 KB (all raw).
- Plan, roadmap_spec.md, security_spec.md, findings.md, progress.md updated; `.npm-cache/` ignored.

## 2026-12-16 — Release-acceptance pass (continued)
- Added `tests/labs/lab-ui-smoke.test.tsx`: React server-render smoke tests for every new lab mode/edge case (Chemistry dilution/pH/titration; Optics real/virtual/infinity; Probability Bayes/simulation/zero-positive warnings), locked-control checks with `predictionUnlocked=false`, `aria-live`/table/chart-alternative assertions, and PredictionGate unanswered/correct/incorrect render states.
- Accessibility fixes: enlarged optics ray checkbox to 24×24 CSS px; added `motion-reduce:transition-none` to locked-lab wrapper and `motion-reduce:animate-none` to Suspense spinner.
- Verification: `npm run typecheck` clean; `npm test` = **30 files / 233 tests passed**; `npm run build` success (entry 1,578.70 KB raw, 11 lab chunks).

## 2026-12-16 — Wave 2 implementation ("continue implementation")
- Added `src/labs/linear-algebra/` (`linear-algebra-logic.ts`, `LinearAlgebraLab.tsx`): 2×2 transform state with clamping/sanitization, det/trace/abs-det area, basis independence, discriminant-based real eigenvalues + eigendirection helper, MN/NM composition multiplication; accessible plane SVG + matrix tables + numeric slider/stepper controls, eigenvector checkbox, locked gating, live result.
- Added `src/labs/genetics/` (`genetics-logic.ts`, `GeneticsLab.tsx`): monohybrid Punnett crosses (AA/Aa/aa), dominant:recessive phenotype ratio, unaffected-sibling carrier probability, deterministic seeded mulberry32 offspring simulation, autosomal recessive/dominant models, pedigree evidence/hypothesis selection; accessible Punnett + pedigree SVGs, table alternatives, seeded simulation bar, locked gating, live result. Scope note explicitly limits to autosomal complete-dominance traits.
- Integrated both labs across schema `LAB_IDS` (13 labs), manifests + generate/explain prompts + JSON payload schemas, `LearnWorkspacePage` lazy imports/switch cases, Marble mappings (linear algebra/genetics), `firestore.rules` allowlist, and knowledge-tree counts.
- Added 4 seed topics (`math.linalg.shear`, `math.linalg.eigenvalues`, `bio.genetics.punnett_monohybrid`, `bio.genetics.pedigree_recessive`) and 4 edges; DAG now 26 topics / 19 edges / 0 cycles, all 12 specialized labs covered. Added prediction + multiple-choice conceptual checks to new topics.
- Tests: added `linear-algebra-logic.test.ts`, `genetics-logic.test.ts`, updated seed satisfiability, DAG, Marble mapping, prompt-eval static cases, and UI render/accessibility smoke tests (including locked control counts and empty-simulation edge case).
- Verification: `npm run typecheck` clean; `npm test` = **32 files / 256 tests passed**; `npm run build` succeeds with separate lazy chunks for all 13 labs (LinearAlgebraLab 18.35 KB, GeneticsLab 28.38 KB raw); entry JS 1,596.95 KB raw (434.98 KB gzip). No new runtime dependencies.
- Updated planning/security docs for Wave 2; SQL remains deferred.

## 2026-12-16 — Seed content expansion ("add more topic as possible as")
- Added 36 new seed curriculum topics (3 per specialized lab across all 12 specialized labs) with prediction + multiple-choice conceptual checks, quick checks, evidence, misconceptions, and 36 new dependency edges. Seed DAG is now **62 topics / 55 edges / 0 cycles**; `general-ink` remains fallback.
- Coverage: Python Trace (+3: `.copy()`, `range()` accumulator, call-stack frames), Visual Math (+3: Riemann sums, tangent slope, circle radius scaling), Physics (+3: elastic, inelastic, oblique 2D collisions), Electronics (+3: parallel current, closed switch, half adder), Stats (+3: empirical 68% rule, shifted normal z-scores, least-squares regression), Music (+3: major triad, minor triad, I–IV–V–I progression), Economics (+3: demand shift, supply shift, Prisoner's Dilemma Nash equilibrium), Chemistry (+3: strong base pH, dilution factor 20, titration equivalence), Optics (+3: concave virtual image, magnified real image, object at focus), Probability (+3: base-rate neglect, specificity jump, simulated posterior), Linear Algebra (+3: 90° rotation, rank-1 projection, composition order), Genetics (+3: testcross, autosomal dominant cross, seeded offspring simulation).
- Updated `dag.test.ts`, `seed-satisfiability.test.ts` (33 config-target topics + 3 deterministic Python trace topics), and `prompt-eval.test.ts` (all 51 topics with prediction/conceptual checks evaluated).
- Verification: `npm run typecheck` clean; `npm test` = **32 files / 258 tests passed**; `npm run build` succeeds with 13 lazy lab chunks; entry JS 1,688.59 KB raw (458.49 KB gzip).

## 2026-12-16 — Full portfolio ("i want all topics")
- Implemented the three previously deferred labs:
  - `digital-logic`: pure logic + accessible `DigitalLogicLab.tsx` (AND/OR/NOT/NAND, up to 6 gates, truth table, presets, cycle rejection, XOR/half-adder/NAND-only checks, 8 verbs, `verify_truth_table`).
  - `algorithms`: pure logic + accessible `AlgorithmsLab.tsx` (binary search, bubble sort, BFS over fixed fixtures, step/run/reset, counters, complexity display, 8 verbs).
  - `sql-query`: `sql.js` ^1.17.0 (MIT) + `@types/sql.js` dev; `schema.ts`, pure `sql-logic.ts` (analysis, fixtures, 11 verbs, no execution), `sql-worker.ts` (lazy WASM, one SELECT/WITH statement, caps, watchdog, structured errors), accessible `SqlQueryLab.tsx` (schema browser, editor, results, expected diff, Retry).
- Integrated all three across `LAB_IDS` (16 labs), manifests/prompts/JSON payload schemas, `LearnWorkspacePage` lazy imports/cases, Marble mappings, and `firestore.rules` allowlist.
- Added 15 seed topics and 12 edges: 4 digital-logic, 4 algorithms, 4 SQL, 2 general-ink (`gen.reflection.own_words`, `gen.annotation.image`), 3 stats. Seed DAG is now **79 topics / 67 edges / 0 cycles**; every specialized lab has ≥ 3 topics and `general-ink` has 2.
- Tests: new `digital-logic.test.ts`, `algorithms.test.ts`, `sql-query.test.ts`; seed-satisfiability proves initial-false/target-true for all 15 new topics; updated DAG counts, prompt-eval (68 topics), Marble mappings, and UI SSR smoke tests (including locked controls).
- Verification: `npm run typecheck` clean; `npm test` = **35 files / 291 tests passed**; `npm run build` succeeds with 16 lazy lab chunks plus separate SQL worker (61.07 KB) and WASM (688.28 KB raw) assets; entry JS 1,718.39 KB raw (467.24 KB gzip); `sql.js` is the only new runtime dependency.
