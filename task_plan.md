# Task Plan — InkLab Lab Expansion Research & Plan

## Goal
Research primary sources and InkLab's specs/codebase, then produce a grounded, prioritized plan to expand the deterministic lab portfolio without breaking security, mastery, or curriculum contracts. User approved the plan ("ok proceed it with the best decision"), so M0–M4 were implemented and verified.

## Current Phase
Complete — Full 16-lab / 79-topic portfolio landed: Wave 1 (M0–M4), Wave 2 (Linear Algebra + Genetics), seed expansion, and the previously deferred Digital Logic, Algorithms, and SQL Query labs plus general-ink/backfill topics. SQL adds `sql.js` as the only new runtime dependency and runs in a lazy Web Worker.

## Phases
### Phase 1 — Inspect InkLab specs and lab platform
**Status:** complete
- Read roadmap_spec.md, security_spec.md, registry, condition catalog, curriculum schema, seed topics, Learn page wiring, research report.
- Findings: 8 labs exist; roadmap is fully marked landed; expansion is greenfield. No git repo present.

### Phase 2 — Validate web research against primary sources
**Status:** complete
- Existing report: docs/research/2026-12-16-lab-expansion-research.md (66 sources).
- Verified primary sources for PhET research, WCAG 2.2 (SC 2.5.7/2.5.8), OpenStax chemistry (molarity/dilution, pH/pOH), OpenStax optics (thin lens/image formation), OpenStax genetics (3:1), Seeing Theory (archived), Nand2Tetris, and sql.js package metadata.

### Phase 3 — Synthesize findings and expansion options
**Status:** complete
- Produced docs/plans/2026-12-16-lab-expansion-plan.md with recommendation, waves, lab contracts, seed topics, integration checklist, acceptance gates, risks, deferred list, and open decisions.

### Phase 4 — Present plan for approval
**Status:** complete
- User approved Wave 1 + 4-topic backfill + platform hardening; SQL deferred; self-learner audience assumption.

### Phase 5 — Execute approved Wave 1 plan (M0–M4)
**Status:** complete
- M0 platform seams: shared condition parser (all 11 labs migrated), manifest single source of truth, lazy-loaded labs, shared `PredictionGate`, shared `LabControls` (numeric slider + stepper, toggle group), guard tests.
- M1 backfill: 4 seed topics (electronics, stats, music, economics), subject tabs + manifest labels, Marble mappings, rules/security/prompt alignment.
- M2 Chemistry Bench (`chemistry-bench`): pure dilution/pH/titration model, accessible SVG/table UI, 3 seed topics, prediction + conceptual checks, tests.
- M3 Ray Optics Bench (`ray-optics`): thin-lens model, ray diagram, screen focus, 2 seed topics, prediction + conceptual checks, tests.
- M4 Probability & Bayes Studio (`probability-bayes`): Bayes tree/frequency grid/confusion matrix + seeded mulberry32 simulation, 2 seed topics, prediction + conceptual checks, tests.
- Finalized seed DAG at 22 topics / 15 edges / 0 cycles, covering all 10 specialized labs (general-ink fallback only).
- Verification: `npx tsc --noEmit` clean; `npx vitest run` = **30 files / 233 tests passed** (including UI SSR/accessibility smoke tests); `npm run build` produced 11 separate lab chunks with entry JS at 1,578.70 KB raw (baseline 2,287.2 KB).

### Phase 6 — Execute Wave 2 (Linear Algebra Transform Lab + Genetics & Pedigree Lab)
**Status:** complete (user: "continue implementation")
- Implemented `src/labs/linear-algebra/linear-algebra-logic.ts` + `LinearAlgebraLab.tsx`: 2×2 transform entries, determinant/trace/abs-det area, basis independence, real/complex eigenvalues and eigendirections, MN/NM composition products, clamped restore snapshots, accessible SVG plane/table UI with numeric controls and locked gating.
- Implemented `src/labs/genetics/genetics-logic.ts` + `GeneticsLab.tsx`: AA/Aa/aa monohybrid Punnett squares, 3:1 phenotype ratios, unaffected-sibling carrier probability (2/3 for Aa×Aa recessive), deterministic seeded mulberry32 offspring simulation, autosomal recessive/dominant models, pedigree hypothesis identification with evidence table, clamped restore snapshots, accessible SVG/table UI with locked gating.
- Integrated both labs into `LAB_IDS`, manifests/prompts/command guides/JSON payload schemas, `LearnWorkspacePage` lazy imports + switch cases, Marble mappings (`linear-algebra`, `genetics`), and `firestore.rules` allowlist.
- Added 4 seed topics (`math.linalg.shear`, `math.linalg.eigenvalues`, `bio.genetics.punnett_monohybrid`, `bio.genetics.pedigree_recessive`) with prediction + conceptual checks; DAG now 26 topics / 19 edges / 0 cycles, covering all 12 specialized labs.
- Verification: `npm run typecheck` clean; `npm test` = **32 files / 256 tests passed**; `npm run build` success with 13 separate lab chunks; entry JS 1,596.95 KB raw (gzip 434.97 KB), LinearAlgebraLab 18.35 KB and GeneticsLab 28.38 KB raw.

### Phase 7 — Seed content expansion ("add more topic as possible as")
**Status:** complete
- Added 36 new seed topics (3 per specialized lab, all 12 labs) and 36 dependency edges; DAG is now **62 topics / 55 edges / 0 cycles**.
- Each new topic includes `predictionCheck`, multiple-choice `conceptualCheck`, `quickChecks`, evidence, and misconceptions; updated DAG, seed-satisfiability (33 reachable config targets + 3 Python trace targets), and prompt-eval static guards.
- Verification: `npm run typecheck` clean; `npm test` = **32 files / 258 tests passed**; `npm run build` succeeds with 13 lazy chunks; entry JS 1,688.59 KB raw (458.49 KB gzip).

### Phase 8 — Full portfolio ("i want all topics")
**Status:** complete
- Implemented `digital-logic`, `algorithms`, and `sql-query` labs with pure logic modules, accessible React components, manifests/prompts/JSON schemas, lazy routing, Marble mappings, and Firestore allowlist (16 labs total).
- SQL lab uses `sql.js` ^1.17.0 (MIT) loaded lazily in a Web Worker with one `SELECT`/`WITH` statement, 2000-char/500-row/20-column caps, 3 s watchdog, and structured errors; `sql-logic.ts` never executes SQL or imports WASM.
- Added 15 seed topics (3 per new lab + 2 general-ink + 3 stats + 1 extra logic/algorithms/SQL each) with 12 edges; DAG now **79 topics / 67 edges / 0 cycles**.
- Verification: `npm run typecheck` clean; `npm test` = **35 files / 291 tests passed**; `npm run build` succeeds with 16 lazy lab chunks + SQL worker/WASM assets.

## Decisions Made
| Decision | Rationale |
|---|---|
| Plan only; no application code changes | User asked to research and plan; design must be approved before implementation |
| Treat existing research report as input to verify, not as unquestioned truth | It predates this turn and all web claims need primary-source grounding |
| Recommend hybrid: platform-lite + 3-lab Wave 1 (chemistry-bench, ray-optics, probability-bayes) + seed-topic backfill | Highest-value non-overlapping domains, zero new runtime dependencies, fixes existing parser/bundle/discoverability gaps |
| Drop standalone digital-logic lab | Duplicates existing electronics-circuit logic gates/half-adder/truth table; extend that lab later |
| Defer sql.js SQL lab, algorithms lab, 3D/molecular simulation, LLM grader of record, server simulation | New WASM/worker/offline-cache burden or conflicts with deterministic browser-only trust boundary |
| Wave 2 scope: linear-algebra, genetics | Completed after user requested continued implementation; strong fit, no new deps, honest autosomal-recessive/dominant scope |
| Backfill one seed topic for each of 4 specialized labs with none (electronics, stats, music, economics) | They exist in code but are hidden from default Knowledge Tree |
| No new runtime dependencies for Wave 1 | Existing React/SVG/TS stack is sufficient |
| Recommend `git init` before implementation | Workspace currently has no git repository, so slices cannot be committed or rolled back |
| Approved implementation: proceed with recommended Wave 1 scope | User said "ok proceed it with the best decision"; SQL deferred and self-learner audience used |
| Escape hatch for snapshot restore in new labs | `restore_snapshot` pipes merged state through `createInitial*State` so hostile/out-of-bounds values clamp deterministically |

## Errors Encountered
| Error | Attempt | Resolution |
|---|---|---|
| `git status` failed: not a git repository | 1 | Recorded; cannot commit docs or inspect history. Proceed without git. |
| `web_fetch` PhET inclusive-design page returned little main content | 1 | Relied on verified W3C WCAG 2.2 pages instead |
| `treg` batch fetch intermittently failed with connection traceback / null results | several | Used successful earlier batch results plus direct `web_fetch`; avoided repeating exact failing call |
| Plan self-review found "all 11 labs have seed topics" inconsistency and `doDrawing` typo | 1 | Corrected: 10 specialized labs have seed topics; general-ink remains fallback; 22 seed topics total; fixed field name and removed stray placeholder |
| `dag.test.ts` referenced non-existent `ConditionValidationResult.errors` | 1 | Switched to `unknownVerbs` + `malformedAtoms` diagnostics |
| Manifest test assumed commandGuide contained condition verbs | 1 | Corrected assertion to match intended contract: generate prompt embeds `generatePrompt` + verbs/ids, explain prompt embeds `commandGuide`, JSON schema enum equals `LAB_IDS` |
| Optics restore test expected negative focal length to override explicit `lensType: "convex"` | 1 | Aligned test with sanitizer: explicit lens type wins and signed focal length is normalized to match it |
| New seed conditions needed reachability proof | 1 | Added `tests/labs/seed-satisfiability.test.ts` proving all 11 new/backfilled topics start unmet and reach their target condition |
| Wave 2 eigenvalue seed target started from rotation and needed m01/m10 zeroed to reach det 1 | 1 | Updated seed-satisfiability target to diagonal stretch `m00=2, m01=0, m10=0, m11=0.5` |
| Wave 2 UI smoke test expected 3:1 ratio on seed topic's initial AA×AA state | 1 | Rendered the punnett UI test with target config `Aa × Aa` while keeping initial state unmet |
| Genetics local helper briefly had unreachable duplicate genotype branches | 1 | Replaced with single canonical two-allele parser used by state, conditions, and commands |

## Next Step
Full 16-lab / 79-topic portfolio is implemented and verified (35 files / 291 tests; typecheck clean; build succeeds with 16 lazy lab chunks + SQL worker/WASM assets; `sql.js` is the only new runtime dependency). No app features remain unimplemented from `roadmap_spec.md`; the remaining backlog is product/engineering follow-ups: live-credential verification (Gemini/Firebase/Polar/Stripe), classroom/teacher layer, new content domains (weak-acid equilibrium, optics mirrors, orbital mechanics, SPICE), and quality/tooling (CI, bundle budget, real-device a11y pass).
