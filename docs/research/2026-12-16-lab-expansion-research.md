# InkLab Lab Expansion Research

**Date:** 16 December 2026  
**Prepared for:** InkLab product and engineering  
**Status:** Research report. No application source code was changed.

**Scope.** This report covers evidence-based design principles, a competitive teardown, a prioritized shortlist of eight new labs, a library evaluation, and platform-level opportunities. It assumes InkLab's current constraints: browser-only, deterministic, mobile-friendly, accessible, no required paid external APIs, and the security invariants in `security_spec.md`.

---

## 1. Executive summary

InkLab already has eight deterministic labs and a two-stage mastery model built on a lab condition plus a conceptual check [1][3][5]. The next expansion should add domains where a learner's manipulation produces an immediate, checkable consequence. The portfolio below adds eight labs with one new runtime dependency (`sql.js`) and no 3D engine; the main cost is interaction design and condition coverage, not rendering (inference).

**Top five recommendations**

1. **Build Chemistry Bench next.** Chemistry is the clearest uncovered core-science domain (inference). Molarity, dilution, and pH are deterministic and visual; PhET and Labster both ship chemistry simulations, but Labster is institutionally priced [29][30][41][46].
2. **Ship Ray Optics and Probability/Bayes as fast followers.** Both are small, need no new runtime dependency, and create strong prediction failures that fit InkLab's schema [5][31][33].
3. **Make prediction, exploration, and explanation the default loop.** InkLab already supports `predictionCheck` and `conceptualCheck`; make the prediction mandatory before the first run, and require a short explanation after a discrepancy [5][15][16].
4. **Turn the lab contract into a platform.** A manifest, snapshot schema, condition DSL, and conformance suite make each new lab cheaper and safer than the last [2][3][4].
5. **Do not chase 3D or an LLM grader.** PhET's evidence supports conceptual understanding, not equipment skill [11]; deterministic conditions are InkLab's defensible assessment layer [2][5].

If one lab ships next quarter, make it Chemistry Bench; if two, add Ray Optics (inference).

---

## 2. Method and confidence

- Reviewed the product/security specs, lab registry, condition catalog, curriculum schema, seed topics, package manifest, and a representative lab [1]–[7].
- Evidence hierarchy: peer-reviewed reviews and meta-analyses, PhET research/design publications, OpenStax, official competitor pages, npm registry data, and library documentation.
- Competitor counts and prices were checked on 16 December 2026 and will change. npm "unpacked size" is a package-size proxy, not shipped bundle size [55]–[65].
- Effort ratings and recommendations labeled "(inference)" are judgments from existing lab patterns, not measured velocity. No user testing, classroom trial, or A/B test was run; learning claims come from published research, not InkLab outcomes.
- Labels: **(inference)** for judgments, **(unverified)** for unconfirmed claims, **(design heuristic)** for plausible but unsettled principles.

---

## 3. Evidence-based design principles

Seven principles matter most for the lab shell. They are ordered by how directly they change what InkLab builds.

| Principle | What the evidence says | Design implication for InkLab |
|---|---|---|
| **Interaction is necessary but not sufficient.** | A meta-analysis of 225 STEM studies found active learning raised exam scores by about 0.47 SD and reduced failure rates from 33.6% to 21.8% [8]. ICAP predicts constructive and interactive activity beats active and passive activity, though a 2026 review reports mixed empirical support [9][10]. | Require a manipulative action before feedback, but add a constructive explanation step; clicking alone is not the learning mechanism. |
| **Prediction before observation.** | Tao and Gunstone's computer-supported prediction study is a foundational example [15]; a 2026 review calls the evidence heterogeneous and often bundled with other supports [16]. | Make `predictionCheck` a gate before the first run. After the result, show prediction vs outcome and ask for a one-sentence explanation when they differ. |
| **Explore first for concepts, then consolidate.** | Productive failure can improve conceptual understanding and transfer; a meta-analysis reports g ≈ 0.36 overall and ≈ 0.58 in high-fidelity designs [17][18]. Effects are strongest for concepts and transfer, not procedures. | Offer an "explore" mode for new concepts, then a short consolidation with a worked example and a transfer check. Do not use discovery alone for procedures. |
| **Fade guidance; do not dump the answer.** | Cognitive load theory and worked-example research show novices benefit from explicit guidance that fades into problem solving [19][20][21]. | Use a three-stage ladder: show a worked step, complete a partial step, then solve solo. Hints should name the next step, not the final answer. |
| **Make difficulty desirable and feedback actionable.** | Spacing, retrieval, interleaving, and generation improve long-term retention even when they feel harder [22]. Feedback is most useful when it addresses the goal, progress, and next step [23]. Active learning can feel less effective even when it produces more learning [24]. | Schedule retrieval across topics, interleave related labs, and write feedback as goal → gap → next action. Do not optimize for felt ease. |
| **Simulate concepts, not equipment.** | PhET's research says sims are more effective for conceptual understanding, while hands-on labs teach equipment skills [11]. Simulation meta-analyses find benefits for complex skills, especially with scaffolding and feedback [25]. | State what each lab can and cannot certify. Use sims for concepts and pre-lab preparation; do not claim equipment competence. |
| **Representations and access are part of the model.** | PhET's principles include making the invisible visible, multiple representations, and implicit guidance [12][13][14]. Concreteness fading moves from concrete to iconic to symbolic [26]. WCAG 2.2 requires 24×24 targets and alternatives to dragging [27]. | Pair every canvas with a symbolic/numeric view; provide keyboard steppers for drags; generate a screen-reader summary from the snapshot; respect reduced motion. |

**Synthesis.** The minimum viable lab loop is: prediction card → manipulable → snapshot strip → actionable feedback → explanation prompt → transfer check. This is an inference from the evidence above, not a tested InkLab protocol. The simulation is only one component; the shell around it carries most of the learning support.

---

## 4. Competitive teardown

The market splits into four groups: research simulations (PhET), math engines and classroom activity builders (GeoGebra, Desmos), institutional virtual labs (Labster, Gizmos), and AI study modes (Khanmigo, Gemini Guided Learning, ChatGPT Study Mode). InkLab sits between them: smaller than a content library, more verifiable than a chat tutor.

| Product | What it does well | What it leaves open |
|---|---|---|
| **PhET** | Free, research-based sims with teacher tips and inclusive features; many are CC BY 4.0 with exceptions [12][28][41][42]. Its site listed 176 sims in 132 languages when checked [41]. | Breadth is not mastery verification; sims do not replace equipment skills [11]. |
| **GeoGebra** | A dynamic math engine with over 1 million free classroom resources and a Classroom layer that monitors student progress in real time; free for non-commercial use [43]. | Math-centric; less structured condition-based mastery than a lab runtime. |
| **Desmos Classroom** | Activity builder and teacher dashboard make orchestration and discussion easy [44]. | Lesson-specific; not a general deterministic lab platform. |
| **Gizmos** | 550+ simulations for grades 3–12, structured inquiry, STEM Cases, reporting, and standards alignment [47]. | Institutional sales model; not open or low-cost for independent learners. |
| **Labster** | 300+ virtual labs, 3D chemistry models, course mapping, and institutional services; plans start at $5,000/year [46]. | Cost and production weight; many conceptual goals do not require 3D. |
| **Brilliant** | Polished visual lessons and an AI tutor by subscription [45]. | Closed content; limited teacher/state transparency. |
| **CK-12** | Free FlexBooks, PLIX interactives, and adaptive practice [48]. | Content-first; labs are supplements rather than a mastery system. |
| **Physics Classroom** | Text plus interactives, with an accessibility toggle and verbose image descriptions [49]. | Physics-only and an older interaction model. |
| **Code/math visualizers** | Python Tutor, VisuAlgo, Algorithm Visualizer, and SQLBolt make execution visible for free [50][36][37][38]; Python Tutor reports 30M+ users [50]. | Few mastery conditions or cross-topic mastery; mostly single-purpose. |
| **AI study modes** | Khanmigo added assignments and practice in 2025 [51]; Google launched Guided Learning in Gemini in 2025 [52]; OpenAI launched Study Mode in July 2025 [53]. | They can explain, but they do not maintain a deterministic manipulable state or verify that the learner did the thing. |

**Three takeaways**

1. **Content breadth is taken; deterministic depth is not.** InkLab should not try to out-produce PhET or Labster. It should out-verify them on a smaller set of concepts (inference).
2. **Classroom workflow is the retention moat.** Desmos, Gizmos, and GeoGebra compete on orchestration and progress visibility [43][44][47]; InkLab's share and mastery records are a foundation, not yet a classroom product [1][2].
3. **AI is commoditizing explanation.** The scarce asset is an inspectable record of what the learner actually did [2][5] — InkLab's natural position.

---

## 5. Prioritized new-lab shortlist

| Order | Lab | Effort | New runtime dependency | Primary reason |
|---|---|---|---|---|
| 1 | Chemistry Bench | M | None | Major core-science gap; deterministic arithmetic and strong visuals [29][30] |
| 2 | Ray Optics Bench | S | None | Exact geometry; small build with high visual payoff [31] |
| 3 | Probability & Bayes Studio | S | None | Under-covered; archived incumbent leaves room [33] |
| 4 | Linear Algebra Transform Lab | S/M | None | Natural extension of visual-math [34] |
| 5 | Digital Logic Lab | M | None | CS progression beyond Python Trace [35] |
| 6 | Genetics & Pedigree Lab | M | None | Biology gap; canonical predictable ratios [32] |
| 7 | Algorithms & Data Structures Lab | M | None | Complements Python Trace with complexity [36][37] |
| 8 | SQL Query Lab | M/L | `sql.js` | Data literacy; active MIT-licensed runtime [38][56] |

### 5.1 Chemistry Bench — `chemistry-bench` (M)

**Learner promise.** Predict and verify how concentration, volume, and pH change when you pour, dilute, and titrate.

**Core interactions.** Pour stock into a beaker; adjust final volume; add indicator; run a titration; form a precipitate; toggle a particle view that shows ions and molecules.

**Deterministic state.** `mode`, `stock_molarity`, `stock_volume_ml`, `final_volume_ml`, `molarity`, `ph`, `indicator_color`, `precipitate_id`, `precipitate_mass_mg`, `step_count`.

**Condition verbs.** `mode_is`, `molarity_near`, `dilution_factor_gte`, `ph_near`, `ph_lte`, `precipitate_formed`, `precipitate_mass_gte`, `indicator_is`, `steps_lte`.

**Example mastery check.** Dilute 25.0 mL of 2.00 M HCl to 500.0 mL; verify `molarity_near:0.100` and `ph_near:1.00`, then explain why pH rises by 1.30 units.

**Effort, dependencies, risks.** M; no new dependency. Risks are model honesty (ideal strong acid, no activity coefficients), precipitation-rule scope creep, and accessible pouring/titration controls.

**Why now.** Chemistry is the largest core-science gap in the current eight labs (inference). The underlying arithmetic is deterministic, and the visual payoff is high [29][30][46].

### 5.2 Ray Optics Bench — `ray-optics` (S)

**Learner promise.** Predict where an image will form before dragging the object, then check the ray diagram against the thin-lens equation.

**Core interactions.** Switch convex/concave; drag object and lens; change focal length; show principal rays; move a screen to find focus.

**Deterministic state.** `lens_type`, `focal_length_cm`, `object_distance_cm`, `object_height_cm`, `image_distance_cm`, `magnification`, `image_real`, `image_inverted`, `rays_visible`.

**Condition verbs.** `lens_type_is`, `focal_length_near`, `object_distance_near`, `image_distance_near`, `magnification_near`, `image_real_is`, `image_inverted_is`, `rays_gte`.

**Example mastery check.** With f = 10 cm and the object at 20 cm, verify `image_distance_near:20`, `magnification_near:-1`, and `image_real_is:true`; explain why the image is inverted.

**Effort, dependencies, risks.** S; no new dependency. Risks are sign-convention confusion and ray-diagram legibility on small screens.

**Why now.** Thin-lens geometry is exact, cheap to compute, and visually immediate; it extends `physics-motion` into a new subdomain [31].

### 5.3 Probability & Bayes Studio — `probability-bayes` (S)

**Learner promise.** Build uncertainty intuition by simulating outcomes, then reconcile observed frequencies with theory.

**Core interactions.** Set prior, sensitivity, and false-positive rate; draw samples; inspect a tree and confusion matrix; update the posterior.

**Deterministic state.** `mode`, `prior`, `sensitivity`, `false_positive`, `posterior`, `samples`, `observed_positive_rate`, `tree_complete`, `seed`.

**Condition verbs.** `mode_is`, `prior_near`, `sensitivity_near`, `false_positive_near`, `posterior_near`, `samples_gte`, `observed_rate_near`, `tree_complete`.

**Example mastery check.** With 1% prevalence, 99% sensitivity, and a 5% false-positive rate, verify `posterior_near:0.167` and `tree_complete`; explain why most positives are false.

**Effort, dependencies, risks.** S; no new dependency. Risks are sampling noise (seeded RNG is required) and reinforcing the base-rate fallacy if feedback is vague.

**Why now.** Probability is under-covered in the current curriculum; Seeing Theory, a strong visual reference, is now archived, leaving room for a maintained interactive [33].

### 5.4 Linear Algebra Transform Lab — `linear-algebra` (S/M)

**Learner promise.** See a matrix as a motion of the plane, not a table of numbers.

**Core interactions.** Drag basis vectors; edit a 2×2 matrix; show the unit square and grid; read the determinant as area; reveal eigenvector directions; compose two transformations.

**Deterministic state.** `m00`, `m01`, `m10`, `m11`, `determinant`, `trace`, `unit_square_area`, `basis_independent`, `eigen_real`, `composition`.

**Condition verbs.** `m00_near` through `m11_near`, `determinant_near`, `trace_near`, `unit_square_area_near`, `basis_independent`, `eigenvalue_real`, `composition_order_is`.

**Example mastery check.** Build a shear that fixes (1,0) and sends (0,1) to (1,1): `m00_near:1`, `m01_near:1`, `m10_near:0`, `m11_near:1`, `determinant_near:1`.

**Effort, dependencies, risks.** S/M; no new dependency (`mathjs` is already installed [7]). Risks are eigenvalue edge cases and a condition-verb explosion if every matrix entry is exposed.

**Why now.** Video series make matrix intuition accessible but passive; interactive manipulation is a natural extension of `visual-math` [34].

### 5.5 Digital Logic Lab — `digital-logic` (M)

**Learner promise.** Go from a truth table to a working circuit, and prove equivalence with fewer gates.

**Core interactions.** Drag AND/OR/NOT/NAND gates; wire inputs and outputs; toggle inputs; auto-fill a truth table; count gates and depth.

**Deterministic state.** `gates`, `wires`, `inputs`, `outputs`, `truth_table`, `gate_count`, `depth`, `nand_only`.

**Condition verbs.** `implements_xor`, `implements_half_adder`, `implements_full_adder`, `truth_table_complete`, `gate_count_lte`, `depth_lte`, `nand_only`, `inputs_gte`.

**Example mastery check.** Build XOR from at most four NAND gates: `implements_xor` + `nand_only` + `gate_count_lte:4`.

**Effort, dependencies, risks.** M; no new dependency. Risks are graph-editor complexity, wire routing, keyboard accessibility, and combinational-loop handling.

**Why now.** Nand2Tetris reports courses at 400+ universities [35]; logic is the next abstraction after Python Trace.

### 5.6 Genetics & Pedigree Lab — `genetics` (M)

**Learner promise.** Predict inheritance from parents, then infer the mode of inheritance from a family tree.

**Core interactions.** Set parent genotypes; fill a Punnett square; simulate offspring; annotate a pedigree; calculate carrier probability.

**Deterministic state.** `mode`, `parent1`, `parent2`, `punnett`, `phenotype_ratio`, `affected_count`, `carrier_probability`, `inheritance_mode`.

**Condition verbs.** `mode_is`, `parent1_is`, `parent2_is`, `punnett_complete`, `phenotype_ratio_near`, `carrier_probability_near`, `inheritance_mode_is`, `affected_count_gte`.

**Example mastery check.** Cross Aa × Aa; verify `punnett_complete`, `phenotype_ratio_near:3`, and `carrier_probability_near:0.667` for an unaffected sibling; then identify an autosomal-recessive pedigree with `inheritance_mode_is:autosomal_recessive`.

**Effort, dependencies, risks.** M; no new dependency. Risks are genetics conventions (dominant/recessive, sex-linked), deterministic "random" offspring, and pedigree layout on mobile.

**Why now.** Biology is the other major uncovered core science (inference); Mendelian ratios are a canonical predictable system with strong visual structure [32].

### 5.7 Algorithms & Data Structures Lab — `algorithms` (M)

**Learner promise.** See the cost of an algorithm, not just its output.

**Core interactions.** Choose an algorithm; step/run; watch comparisons, swaps, visited nodes, and the call stack; compare against a complexity curve.

**Deterministic state.** `algorithm`, `array`, `target`, `steps`, `comparisons`, `swaps`, `visited`, `found`, `complexity`.

**Condition verbs.** `algorithm_is`, `target_found`, `comparisons_lte`, `steps_lte`, `swaps_lte`, `visited_count_lte`, `complexity_is`, `array_sorted`.

**Example mastery check.** Find a target in a sorted 32-element array with `algorithm_is:binary_search`, `target_found`, and `comparisons_lte:5`.

**Effort, dependencies, risks.** M; no new dependency. Risks are overlap with Python Trace and scope drift into a full CS curriculum.

**Why now.** VisuAlgo and Algorithm Visualizer make execution visible but are broad and mostly passive; InkLab can add verifiable conditions and mastery [36][37].

### 5.8 SQL Query Lab — `sql-query` (M/L)

**Learner promise.** Ask a question of data, write the query, and see why the result answers it.

**Core interactions.** Browse schema; edit and run SQL; diff actual vs expected rows; inspect grouping and join steps; see row counts.

**Deterministic state.** `query`, `result_rows`, `row_count`, `columns`, `error`, `uses_join`, `uses_group_by`, `uses_having`, `query_count`.

**Condition verbs.** `result_matches_expected`, `row_count_is`, `columns_are`, `uses_join`, `uses_group_by`, `uses_having`, `no_select_star`, `query_count_lte`, `error_is`.

**Example mastery check.** List customers with order totals above $100, highest first, in one query: `result_matches_expected` + `uses_group_by` + `uses_having` + `query_count_lte:1`.

**Effort, dependencies, risks.** M/L; `sql.js` lazy-loaded in a worker [39][56]. Risks are WASM load size, SQL sandboxing, collation/result determinism, and grid accessibility.

**Why now.** `sql.js` is active and MIT-licensed [56]; SQLBolt is a long-running interactive SQL tutorial [38]; data literacy is adjacent to `stats-data` and `python-trace`.

---

## 6. Library evaluation

InkLab's installed stack already includes React 19, XState, Rough.js, `mathjs`, Motion, Zustand, and Zod [7]. None of the shortlisted labs requires a 3D engine. The only recommended new runtime dependency is `sql.js`, loaded lazily for the SQL lab.

| Library | License | Unpacked size (proxy) | Maintenance signal | Recommendation |
|---|---|---|---|---|
| **Mafs** 0.21.0 | MIT | 435 KB | Last publish Oct 2024; ~50.5k weekly downloads | Good React math-scene ergonomics, but stale; use only if it saves more than two weeks [54][55] |
| **sql.js** 1.17.0 | MIT | 30.9 MB (many builds; core wasm roughly 1.5 MB) | Last publish Nov 2026; ~7.3M weekly | Recommended for SQL; lazy-load in a worker [39][56] |
| **3Dmol.js** 3.0.0 | BSD-3-Clause | 16 MB | Last publish Nov 2026; ~165k weekly | Defer; build 2D chemistry first [40][57] |
| **vis-network** 10.1.7 | Apache-2.0 / MIT | 82.6 MB | Last publish Dec 2026; ~1.38M weekly | Useful for graph algorithms but heavy; custom SVG may win [58] |
| **d3** 7.9.2 | ISC | 861 KB | Last publish Nov 2026 | Good for probability/statistics visuals; import only needed modules [59] |
| **matter-js** 0.20.0 | MIT | 905 KB | Last publish Jun 2024; ~580k weekly | Avoid; stale, and `physics-motion` is already custom [60] |
| **cannon-es** 0.20.0 | MIT | 756 KB | Last publish Aug 2022; ~292k weekly | Avoid; stale and unnecessary [61] |
| **@rdkit/rdkit** 2026.9.3 | BSD-3-Clause | 7.4 MB | Last publish Nov 2026; ~156k weekly | Powerful, but WASM-heavy; defer until molecule work is core [62] |
| **ml-matrix** 6.15.1 | MIT | 1.09 MB | Last publish Oct 2026; ~2.3M weekly | Prefer the already-installed `mathjs` for matrix math [7][63] |
| **KaTeX** 0.19.1 | MIT | 3.95 MB | Last publish Oct 2026; ~52M weekly | Recommended for formula rendering; subset fonts and CSS [64] |
| **three** 0.187.0 | MIT | 20.5 MB | Last publish Oct 2026; ~43.9M weekly | Only if 3D becomes a product requirement; not for this shortlist [65] |

**Reading the table.** Package size is not bundle size. `sql.js` ships multiple builds, `three` includes examples and addons, and `vis-network` includes several distributions. Measure the actual production bundle with the Vite build analyzer before adopting anything (inference). Weekly downloads are a popularity signal, not a quality guarantee.

---

## 7. Platform opportunities

1. **Lab contract v1 and a conformance suite.** Write down the manifest, snapshot schema, condition DSL, and golden traces. Every lab should ship with deterministic test vectors for every condition verb. This is the difference between eight one-off labs and a platform [2][3][4].
2. **Prediction-first session shell.** Make prediction → explore → explain → transfer a reusable shell, not a per-lab feature. Log whether the prediction changed after observation; that discrepancy is a strong teaching moment [5][15][16].
3. **Mastery-aware practice queue.** Use the existing topic DAG and mastery records to schedule retrieval and interleaving across labs, instead of only showing the "next" topic. This is an inference from desirable-difficulties research, not a validated scheduler [5][22].
4. **Teacher/classroom layer.** Assignment links, read-only progress, share projection, and printable lab cards would address the workflow moat that Desmos, Gizmos, and GeoGebra already exploit [43][44][47]. Keep share payloads within the existing projection rules [2].
5. **Accessibility preset.** A first-class mode with keyboard steppers for every drag, screen-reader summaries generated from the snapshot, reduced motion, high contrast, and 24×24 targets. This is required by WCAG 2.2 and is also a practical differentiator for canvas labs [27][28].
6. **Deterministic AI co-pilot.** Let AI read the snapshot, propose actions from `supportedActions`, and propose conditions from the catalog; validate both server-side. Never let the model mutate lab state directly. This is the defensible middle ground between chat-only study modes and unverified sandboxes [2][3][4][51][52][53].

The through-line: every platform feature should make the deterministic state more useful, never replace it with a model's opinion (inference).

---

## 8. Do-not-build / defer list

| Item | Decision | Reason |
|---|---|---|
| Full 3D, Labster-style virtual labs | **Do not build** | Production cost, accessibility risk, and mobile performance; PhET shows 2D simulations can be effective for conceptual understanding [11][12][46] |
| Server-side physics/chemistry simulator | **Do not build** | Violates the browser-only, deterministic constraint [1][2] |
| LLM as the grader of record | **Do not build** | Non-deterministic; mastery must remain condition-based and reproducible [2][5] |
| VR/AR | **Do not build** | High cost and no near-term fit with InkLab's browser-only, low-bandwidth posture (inference) |
| Molecular 3D viewer (`3Dmol.js` / RDKit) | **Defer** | Wait until the chemistry bench validates demand for molecular work [40][57][62] |
| Orbital mechanics | **Defer** | Deterministic but visually and mathematically heavy; lower near-term curriculum fit (inference) |
| PID/control systems | **Defer** | Overlaps `physics-motion` and needs a control-theory scope (inference) |
| Full SPICE circuit simulator | **Defer** | The existing electronics lab covers core learning goals; SPICE is heavy and hard to make accessible (inference) |
| Multiplayer/collaboration | **Defer** | Security and state-sync complexity with no validated learner need (inference) |
| Content marketplace | **Defer** | Moderation and security burden would distract from the lab platform (inference) |

---

## 9. Open questions

1. **Which segment is primary:** self-learners, classroom teachers, or bootcamps? The answer determines whether the teacher layer or the solo mastery loop gets built first.
2. **What is the minimum evidence bar for a new lab?** A reasonable starting point is 8 think-aloud sessions, a pre/post concept check, and condition conformance tests (inference).
3. **How deep should chemistry go?** Solution chemistry only, or stoichiometry, equilibrium, and redox in the first release?
4. **Is SQL part of InkLab's identity,** or a distraction from simulation-led STEM? The answer changes the priority of the only new runtime dependency.
5. **What is the bundle budget?** A defensible target is a small initial bundle plus lazy-loaded lab chunks, but the exact numbers need a product decision (inference).
6. **How will AI hints be evaluated** for not giving away answers? A condition-grounded hint rubric and an eval set are needed before shipping the co-pilot.

---

## 10. Sources

Internal repository sources are cited by path; they are not public URLs. Web sources were accessed on 16 December 2026.

1. InkLab, `roadmap_spec.md` (repository file).
2. InkLab, `security_spec.md` (repository file).
3. InkLab, `src/labs/registry.ts` (repository file).
4. InkLab, `src/labs/condition-catalog.ts` (repository file).
5. InkLab, `src/curriculum/schema.ts` (repository file).
6. InkLab, `src/curriculum/seed/topics.ts` (repository file).
7. InkLab, `package.json` (repository file).
8. Freeman, S., et al. (2014). Active learning increases student performance in science, engineering, and mathematics. *PNAS*, 111(23), 8410–8415. https://pmc.ncbi.nlm.nih.gov/articles/PMC4060654
9. Chi, M. T. H., & Wylie, R. (2014). The ICAP framework. *Educational Psychologist*, 49(4), 219–243. https://education.asu.edu/sites/g/files/litvpz656/files/lcl/chiwylie2014icap_2.pdf
10. Wekerle, C., Sailer, M., Kollar, I., & Fütterer, T. (2027). The effects of ICAP learning activities on learning outcomes. *Learning and Instruction*, 107, 102482. https://doi.org/10.1016/j.learninstruc.2026.102482
11. PhET Interactive Simulations. Research. https://phet.colorado.edu/en/research
12. PhET Interactive Simulations. About PhET. https://phet.colorado.edu/en/about
13. PhET Interactive Simulations. PhET Look and Feel. https://phetsims.colorado.edu/publications/PhET%20Look%20and%20Feel.pdf
14. PhET Interactive Simulations. PhET Design Process. https://phetsims.colorado.edu/publications/phet_design_process.pdf
15. Tao, P.-K., & Gunstone, R. F. (1999). The process of conceptual change in force and motion during computer-supported physics instruction. *Journal of Research in Science Teaching*, 36(7), 859–882. https://doi.org/10.1002/(sici)1098-2736(199909)36:7%3c859::aid-tea7%3e3.0.co;2-j
16. Nantsou, T., et al. (2026). Predict–observe–explain in science education: A narrative review. *Encyclopedia*, 6(11), 242. https://www.mdpi.com/2673-8392/6/11/242
17. Kapur, M. (2016). Examining productive failure, productive success, unproductive failure, and unproductive success in learning. *Educational Psychologist*, 51(2), 289–299. https://doi.org/10.1080/00461520.2016.1155457
18. Sinha, T., & Kapur, M. (2021). When problem solving followed by instruction outperforms instruction followed by problem solving: A meta-analysis. *Review of Educational Research*, 91(4), 539–579. https://doi.org/10.3102/00346543211019105
19. Sweller, J., van Merriënboer, J. J. G., & Paas, F. (2019). Cognitive architecture and instructional design: 20 years later. *Educational Psychology Review*, 31, 261–292. https://link.springer.com/article/10.1007/s10648-019-09465-5
20. Renkl, A., & Atkinson, R. K. (2003). Structuring the transition from example study to problem solving in cognitive skill acquisition. *Educational Psychologist*, 38(1), 15–22. https://doi.org/10.1037/0022-0663.95.4.774
21. Paas, F., & van Merriënboer, J. J. G. (2020). Cognitive-load theory: Methods to manage working memory load in the learning of complex tasks. *Current Directions in Psychological Science*, 29(4), 394–398. https://journals.sagepub.com/doi/full/10.1177/0963721420922183
22. Bjork, E. L., & Bjork, R. A. (2011). Making things hard on yourself, but in a good way: Creating desirable difficulties to enhance learning. https://bjorklab.psych.ucla.edu/wp-content/uploads/sites/13/2016/11/Making-Things-Hard-on-Yourself-but-in-a-Good-Way-20111.pdf
23. Hattie, J., & Timperley, H. (2007). The power of feedback. *Review of Educational Research*, 77(1), 81–112. https://journals.sagepub.com/doi/full/10.3102/003465430298487
24. Deslauriers, L., McCarty, L. S., Miller, K., Callaghan, K., & Kestin, G. (2019). Measuring actual learning versus feeling of learning in response to being actively engaged in the classroom. *PNAS*, 116(39), 19251–19257. https://www.pnas.org/doi/10.1073/pnas.1821936116
25. Chernikova, O., Heitzmann, N., Stadler, M., Holzberger, D., Seidel, T., & Fischer, F. (2020). A systematic review of simulation-based learning in higher education. *Review of Educational Research*, 90(4), 499–541. https://journals.sagepub.com/doi/full/10.3102/0034654320933544
26. Fyfe, E. R., McNeil, N. M., Son, J. Y., & Goldstone, R. L. (2014). Concreteness fading in mathematics and science instruction: A systematic review. *Educational Psychology Review*, 26, 9–25. https://link.springer.com/article/10.1007/s10648-014-9249-3
27. W3C. Web Content Accessibility Guidelines (WCAG) 2.2. https://www.w3.org/TR/WCAG22/
28. PhET Interactive Simulations. Inclusive Design: Features. https://phet.colorado.edu/en/inclusive-design/features
29. OpenStax. *Chemistry 2e*, 3.3 Molarity. https://openstax.org/books/chemistry-2e/pages/3-3-molarity
30. OpenStax. *Chemistry 2e*, 14.2 pH and pOH. https://openstax.org/books/chemistry-2e/pages/14-2-ph-and-poh
31. OpenStax. *College Physics 2e*, 25.6 Image Formation by Lenses. https://openstax.org/books/college-physics-2e/pages/25-6-image-formation-by-lenses
32. OpenStax. *Biology 2e*, 12.1 Mendel's Experiments and the Laws of Probability. https://openstax.org/books/biology-2e/pages/12-1-mendels-experiments-and-the-laws-of-probability
33. Kunin, D., Guo, J., Devlin, T. D., & Xiang, D. Seeing Theory. https://seeing-theory.brown.edu/
34. 3Blue1Brown. Linear algebra lessons. https://www.3blue1brown.com/?topic=linear-algebra
35. Nand2Tetris. From Nand to Tetris. https://www.nand2tetris.org/
36. VisuAlgo. https://visualgo.net/en
37. Algorithm Visualizer. GitHub repository. https://github.com/algorithm-visualizer/algorithm-visualizer
38. SQLBolt. Interactive SQL lessons. https://sqlbolt.com/
39. sql.js. GitHub repository. https://github.com/sql-js/sql.js
40. 3Dmol.js. Documentation. https://3dmol.csb.pitt.edu/doc/index.html
41. PhET Interactive Simulations. Home. https://phet.colorado.edu/
42. PhET Interactive Simulations. Licensing. https://phet.colorado.edu/en/licensing
43. GeoGebra. About GeoGebra. https://www.geogebra.org/about
44. Desmos Classroom. Activities. https://teacher.desmos.com/activities
45. Brilliant. https://brilliant.org/
46. Labster. Simulations. https://www.labster.com/simulations
47. ExploreLearning. Gizmos. https://www.explorelearning.com/gizmos
48. CK-12. Overview. https://www.ck12.org/pages/overview
49. The Physics Classroom. https://www.physicsclassroom.com/
50. Python Tutor. https://pythontutor.com/
51. Khan Academy. Need to know: Summer 2025 smarter assignments and bonus practice questions. https://blog.khanacademy.org/need-to-know-summer-2025-smarter-assignments-and-bonus-practice-questions
52. Google. Guided Learning in Gemini. https://blog.google/products-and-platforms/products/gemini/guided-learning-google-gemini/
53. Ars Technica. (2025, July). ChatGPT's new Study Mode is designed to help you learn, not just give answers. https://arstechnica.com/ai/2025/07/chatgpts-new-study-mode-is-designed-to-help-you-learn-not-just-give-answers/
54. Mafs. GitHub repository. https://github.com/stevenpetryk/mafs
55. npm. `mafs` package metadata. https://registry.npmjs.org/mafs
56. npm. `sql.js` package metadata. https://registry.npmjs.org/sql.js
57. npm. `3dmol` package metadata. https://registry.npmjs.org/3dmol
58. npm. `vis-network` package metadata. https://registry.npmjs.org/vis-network
59. npm. `d3` package metadata. https://registry.npmjs.org/d3
60. npm. `matter-js` package metadata. https://registry.npmjs.org/matter-js
61. npm. `cannon-es` package metadata. https://registry.npmjs.org/cannon-es
62. npm. `@rdkit/rdkit` package metadata. https://registry.npmjs.org/@rdkit%2Frdkit
63. npm. `ml-matrix` package metadata. https://registry.npmjs.org/ml-matrix
64. npm. `katex` package metadata. https://registry.npmjs.org/katex
65. npm. `three` package metadata. https://registry.npmjs.org/three
66. npm. Downloads API, example query for `mafs`. https://api.npmjs.org/downloads/point/last-week/mafs
