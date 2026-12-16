# Task Plan — InkLab Lab Expansion Research & Plan

## Goal
Research primary sources and InkLab's specs/codebase, then produce a grounded, prioritized plan to expand the deterministic lab portfolio without breaking security, mastery, or curriculum contracts. User approved the plan ("ok proceed it with the best decision"), so M0–M4 were implemented and verified.

## Current Phase
Complete — Wave 1 (M0–M4) implemented, tested, built, and documented. Wave 2 remains gated.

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

## Decisions Made
| Decision | Rationale |
|---|---|
| Plan only; no application code changes | User asked to research and plan; design must be approved before implementation |
| Treat existing research report as input to verify, not as unquestioned truth | It predates this turn and all web claims need primary-source grounding |
| Recommend hybrid: platform-lite + 3-lab Wave 1 (chemistry-bench, ray-optics, probability-bayes) + seed-topic backfill | Highest-value non-overlapping domains, zero new runtime dependencies, fixes existing parser/bundle/discoverability gaps |
| Drop standalone digital-logic lab | Duplicates existing electronics-circuit logic gates/half-adder/truth table; extend that lab later |
| Defer sql.js SQL lab, algorithms lab, 3D/molecular simulation, LLM grader of record, server simulation | New WASM/worker/offline-cache burden or conflicts with deterministic browser-only trust boundary |
| Wave 2 gated: linear-algebra, genetics | Strong fit but start after Wave 1 review |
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

## Next Step
Wave 1 is ready for release review; Wave 2 (Linear Algebra Transform Lab, Genetics & Pedigree Lab) remains gated on usage/content review.
