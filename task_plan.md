# Task Plan — InkLab Lab Expansion Research & Plan

## Goal
Research primary sources and InkLab's specs/codebase, then produce a grounded, prioritized plan to expand the deterministic lab portfolio without breaking security, mastery, or curriculum contracts.

## Current Phase
Phase 4 — present plan for approval (no implementation until approved)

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
**Status:** in_progress
- Summarize plan and ask for approval before any implementation.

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

## Errors Encountered
| Error | Attempt | Resolution |
|---|---|---|
| `git status` failed: not a git repository | 1 | Recorded; cannot commit docs or inspect history. Proceed without git. |
| `web_fetch` PhET inclusive-design page returned little main content | 1 | Relied on verified W3C WCAG 2.2 pages instead |
| `treg` batch fetch intermittently failed with connection traceback / null results | several | Used successful earlier batch results plus direct `web_fetch`; avoided repeating exact failing call |
| Plan self-review found "all 11 labs have seed topics" inconsistency and `doDrawing` typo | 1 | Corrected: 10 specialized labs have seed topics; general-ink remains fallback; 22 seed topics total; fixed field name and removed stray placeholder |

## Next Step
Await user approval on Wave 1 scope, SQL/data-literacy priority, and audience assumption; then start M0 platform seams.
