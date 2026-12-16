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
