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
