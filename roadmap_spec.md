# Product Roadmap Specification — InkLab

> **Status:** Implemented (captured 2026-12-15; all roadmap deliverables landed and deterministically verified). 2026-12-16: approved Lab Expansion Wave 1 (11 labs, 22 seed topics) and Wave 2 (Linear Algebra Transform Lab + Genetics & Pedigree Lab) landed — 13 labs, 26 seed topics, shared condition parser, manifests, lazy loading, shared prediction gate. Seed content expansion added 36 more topics (3 per specialized lab) — 13 labs, 62 seed topics / 55 edges. See [docs/plans/2026-12-16-lab-expansion-plan.md](./docs/plans/2026-12-16-lab-expansion-plan.md) §13–§15.
> **Companion spec:** [security_spec.md](./security_spec.md) — every item below must preserve its ownership, credit-ledger, and payload-bounds invariants.
> **Scope:** Further product, curriculum, rendering, streaming, persistence, quality, and monetization work for InkLab, ordered from highest-leverage product upgrades to long-term platform scale.
> **Verification note:** `npm run typecheck`, `npm test`, and `npm run build` are the required offline checks. Live Gemini AI/voice, Firestore account sync/credits, and Polar/Stripe checkout/webhooks require deployment credentials (`GEMINI_API_KEY`, Firebase service account, `POLAR_*`/`STRIPE_*`) and are exercised through opt-in live eval (`RUN_LIVE_PROMPT_EVALS=1 npm run eval:prompts`) and mocked server contract tests rather than the default test run.

Legend: `[x]` landed and verified in this workspace; `[ ]` proposed and not yet implemented.

---

## 0. Current Baseline

The P0/P1 foundation work from the code review is already in place:

- [x] **Pyodide reliability:** separate 20s WASM boot timeout vs. 2s per-execution timeout, worker `ready` handshake, and per-step heap scope so `id()` keys never collide across steps (`src/labs/python-trace/`).
- [x] **Beat replay/resume sync:** replay rebuilds ink elements from beat 0, `paused → playing_beat` on the same beat resumes audio instead of restarting, and audio unlocks on the learner gesture (`src/pages/LearnWorkspacePage.tsx`, `src/pages/BeatPlaygroundPage.tsx`, `src/engine/audio/BeatAudioPlayer.ts`).
- [x] **Server-side trust boundary:** Firebase ID tokens are verified on AI routes; credit profile creation, reservation, settlement, and refund run server-side; clients cannot write `creditBalanceMillicredits` or `credit_ledger` (`server.ts`, `server/credits-server.ts`, `firestore.rules`).
- [x] **Mobile navigation:** responsive drawer menu in `src/components/Header.tsx`.

Everything not marked `[x]` in this document is a proposal. Implementation should land in the build order described in [§6](#6-recommended-build-order).

---

## 1. Upgrade Existing Labs (TeddyRook + Sketchd Depth)

### 1.1 Make `PythonTraceLab` Full-Featured (`src/labs/python-trace/`)

Current gaps: `MemoryDiagram.tsx` renders single-level `locals → heap` boxes, and `fallback-tracer.ts` does not handle functions or recursion.

- [x] **Call Stack Frame Rendering**
  - Extend `TraceStep` with a call-stack shape:

    ```ts
    frames: Array<{
      fnName: string;
      line: number;
      locals: Record<string, string>;
    }>;
    ```

  - Recursive calls such as `fib(3) → fib(2) → fib(1)` must stack visually in `MemoryDiagram` so each active frame shows its own locals and heap references.
  - Both the local fallback tracer and the Pyodide worker serializer should emit the same frame shape so the UI behaves identically for fast fallback and full traces.
  - **Acceptance:** stepping through a recursive function displays nested active frames, unwinds them on return, and still clamps the selected step when the trace shrinks.

- [x] **Nested Heap Pointers**
  - Render 2-level heap arrows for nested structures — e.g. `matrix = [[1, 2], [3, 4]]` and dictionaries `{key: ref}` — so nested references are visually distinct from leaf primitives.
  - **Acceptance:** a shallow copy shares the inner list reference, while `copy.deepcopy` shows separate graph nodes; pointer arrows remain legible without overlapping heap boxes.

- [x] **"Predict Before Running" Gate (TeddyRook pattern)**
  - Add an optional `predictionCheck` field to `TopicSchema`, e.g. *"Before stepping line 4, what will `print(a)` output?"* with 2–3 clickable answer pills.
  - Zero AI cost; targets active recall before the learner runs or steps the trace.
  - Absence of the field must preserve current topic behavior.
  - **Acceptance:** answering a pill records the prediction and lets the learner proceed to run/step; seeded topics can opt in without breaking existing prompt/schema consumers.

- [x] **In-Lab "Why This Line?" Button**
  - Add a subtle `?` button next to the active traced line in `PythonTraceLab.tsx`.
  - On click it automatically asks the AI Tutor about that exact source line plus the current heap/locals state.
  - **Acceptance:** the request includes the line number/text, current locals/heap summary, and learner code; it uses the authenticated AI route (never a browser-held API key) and leaves the local trace usable if the request fails.

### 1.2 Expand `VisualMathLab` & `PhysicsMotionLab`

- [x] **Interactive Calculus Mode (`visual-math`)**
  - Add a **Derivative / Integral Explorer** with an `f(x)` slider and live tangent slope `f′(x)`.
  - Overlay Riemann-sum rectangles under the curve as the number of rectangles `n → ∞`.
  - **Acceptance:** changing the point updates the tangent line/slope readout; changing `n` visibly refines the rectangle approximation toward the definite integral.

- [x] **2D Vector & Collision Mode (`physics-motion`)**
  - Add elastic vs. inelastic 1D and 2D momentum collisions.
  - Learners adjust masses `m₁`, `m₂` and the coefficient of restitution `e`, then watch kinetic-energy and momentum bars update.
  - **Acceptance:** momentum is conserved across collisions; kinetic energy is conserved at `e = 1` and lost at `e < 1`; the visual state and bars agree with the readout.

---

## 2. Plug In the Remaining 4 Domain Labs (`src/labs/registry.ts`)

Because labs are decoupled behind `LabController` (`executeCommand`, `getSnapshot`, `checkCondition`), these should be added without modifying the core beat engine. Each new lab requires extending the lab registry metadata, topic `labId` schema enum, snapshot typing, and `initialLabConfig` handling.

- [x] **Lab 4 — Electronics & Digital Logic (`electronics-circuit`)**
  - **DC Circuit Sandbox:** interactive battery, series/parallel resistors, switch, LED, and live voltage/current readout using a lightweight TypeScript nodal solver, with animated current dots.
  - **Logic Gate + Truth Table Builder:** toggle `A` and `B` inputs (`0`/`1`) into AND, OR, XOR, NAND, and Half-Adder circuits with live wire highlights and an auto-syncing Interactive Truth Table (TeddyRook-style).
  - **Acceptance:** switching topology or inputs updates solver outputs deterministically; every gate combination matches its truth table; both modes support `labCommand` actions and mastery conditions.

- [x] **Lab 5 — Statistics & Data (`stats-data`)**
  - **Normal Distribution / Z-Score Slider:** adjust distribution parameters (`μ`, `σ`) and `z`-score with a shaded probability tail.
  - **Interactive Linear Regression:** click the scatter plot to add or drag an outlier point; the least-squares regression line and `R²` update live.
  - **Acceptance:** shaded area and regression outputs update immediately and match deterministic reference calculations for seeded conditions.

- [x] **Lab 6 — Music Theory & Ear Training (`music-theory`)**
  - Built with the native Web Audio API (zero external audio files): clickable 2-octave piano, Circle of Fifths, and harmonic waveform view.
  - `labCommand` can play intervals, triads, or chord progressions while `InkCanvas` sketches the corresponding scale degrees.
  - **Acceptance:** audio starts only after a user gesture/audio unlock; pitches and chord qualities match the selected piano/Circle-of-Fifths state; commands are eligible for mastery conditions.

- [x] **Lab 7 — Economics & Game Theory (`economics-sim`)**
  - **Supply & Demand Shifts:** move supply/demand curves with live equilibrium price and quantity, plus consumer/producer surplus shading.
  - **2×2 Prisoner's Dilemma Payoff Matrix:** show best-response arrows and a Nash Equilibrium detector.
  - **Acceptance:** equilibrium and surplus regions recompute on every shift; the Nash detector follows best responses for arbitrary payoff values and highlights the equilibrium cell.

---

## 3. Next-Level InkCanvas, Streaming & Live Voice (`src/engine/` & `src/ai/`)

### 3.1 Richer `InkActionSchema` Visual Primitives (`src/engine/beat-schema.ts` & `primitives.ts`)

Current primitives: `draw_box`, `draw_arrow`, `draw_text`, `highlight`, `clear_canvas`. Add:

| Primitive | Required behavior | Primary use cases |
| --- | --- | --- |
| `draw_circle` / `draw_ellipse` | Rough.js circles/ellipses with position, radii, stroke/fill, and standard timing fields. | Venn diagrams, orbits, unit circles, tree nodes |
| `draw_curve` | Rough.js quadratic/cubic Bezier path driven by `points: [number, number][]`. | Parabolas, waves, hand-drawn arcs |
| `strike_through` | Quick diagonal/horizontal cross-out over a `targetId`. | Crossing out a replaced value (`score = 10`) or a misconception |
| `background_image` / Image Annotation Mode | Learners upload a screenshot/photo (textbook diagram, map, biology cell) as the `InkCanvas` backdrop; the AI can then answer general questions outside the built-in labs by drawing arrows/highlights directly over normalized `[0..1000, 0..600]` image coordinates (Sketchd-style). | General image Q&A and annotation |

**Acceptance:**
- Existing action payloads remain valid; new primitives are part of the discriminated union, prompt JSON schema, renderer, replay reconstruction, and `BeatTimeline` validation.
- `highlight` and `strike_through` targets must reference an earlier element in the same beat/timeline.
- Image annotation coordinates are normalized to the canvas space regardless of source image dimensions; uploaded images stay learner-owned.

### 3.2 Beat Streaming — Eliminate the 3–6 Second Wait (SSE)

Current flow: `POST /api/tutor/explain` waits for the full LLM JSON and all TTS clips (`Promise.all`) before responding.

- [x] Switch `/api/tutor/explain` to Server-Sent Events (`text/event-stream`) or NDJSON streaming.
- [x] Stream `lessonTitle` plus `beat[0]` as soon as Beat 1's TTS clip is ready (~1s).
- [x] Start playing Beat 1 immediately while Beats 2–4 synthesize in the background.
- [x] **Acceptance:** time-to-first-audio drops to roughly one clip; the client handles partial timeline updates without resetting playback; late-beat errors surface without corrupting Beat 1; authentication, server-side credit reservation/settlement, and refund on aborted/failed streams remain enforced.

### 3.3 Sub-Beat Alignment & Optional Live "Barge-In" Voice

- [x] **Word-Boundary Timing**
  - Split longer beats or request word/sentence timing from TTS so `draw_arrow` fires on the exact spoken phrase instead of relying on guessed `delayMs`.
  - **Acceptance:** when timing data is present, ink actions use it; when absent, the existing `delayMs` + duration fallback remains accurate.
- [x] **Live Voice Q&A Toggle**
  - Keep the structured Beat Pipeline (deterministic, accurate, low cost) as the default for lessons.
  - Add an optional **Live Mic Conversation** mode via the Gemini Live API (WebSocket) where learners can interrupt mid-sentence (e.g. *"Wait, why does `b` change too?"*) and the model calls InkLab's `inkActions` and `labCommand` tools in real time.
  - **Acceptance:** entering live mode is explicit; interrupting stops current audio/ink playback; tool calls route through the same validated schemas as the beat pipeline; server credentials are never exposed to the browser.

---

## 4. Curriculum, Assessment & `os-taxonomy` Integration

### 4.1 Real `withmarbleapp/os-taxonomy` Adapter (`src/curriculum/marble-adapter.ts`)

Current gap: `src/curriculum/importer.ts` requires InkLab-specific fields (`labId`, `initialLabConfig`, `assessmentCondition`).

- [x] Build an adapter accepting raw `topics.json` + `dependencies.json` from `withmarbleapp/os-taxonomy`.
- [x] Auto-map subjects to labs:

  | `os-taxonomy` subject | InkLab target |
  | --- | --- |
  | Mathematics | `visual-math` |
  | Computing | `python-trace` |
  | Physics / Science | `physics-motion` or `general-ink` |

- [x] Generate sensible default `initialLabConfig` and `quickChecks` so hundreds of real curriculum nodes can be imported in seconds.
- [x] **Acceptance:** adapted output validates against `CurriculumBundleSchema`, passes `validateDagNoCycles`, preserves stable IDs/slugs, and handles missing/unmapped subject metadata with a deterministic `general-ink` fallback rather than crashing the import.

### 4.2 Two-Stage Mastery Verification (`LearnWorkspacePage.tsx`)

Current gap: "Check Mastery" only checks `labRef.current?.checkCondition(topic.assessmentCondition)`, so a learner could move sliders until the condition turns green without demonstrating understanding.

Require **both** stages before mastery is awarded:

1. **Lab State Check** — hands-on condition (`topic.assessmentCondition`) is satisfied in the live lab.
2. **Conceptual Micro-Check** — one of:
   - a deterministic multiple-choice question, or
   - a one-sentence *"Explain why in your own words"* response graded cheaply by Gemini.

**Acceptance:** mastery is never recorded unless both stages pass; AI-grading failures do not unlock mastery; failed attempts update `failedAssessmentAttempts` and evidence; AI grading runs through the authenticated server route (no client key) and does not alter server-owned credit balances outside the normal ledger flow.

### 4.3 Guided Tracks, Next-Topic Stepper & Spaced Repetition

- [x] **Next-Lesson Flow:** add a `Continue to Next Unlocked Topic →` button inside the **Mastery verified!** banner in `LearnWorkspacePage.tsx`, so learners flow through a track without returning to `/tree` each time.
- [x] **Spaced Repetition Review Queue:** add `lastMasteredAt` and `nextReviewAt` to `TopicMasteryRecord` and surface a **"Due for 2-Min Refresh"** strip at the top of `/tree`.
- [x] **Acceptance:** existing mastery records without the new fields remain valid; mastering schedules the next review; due topics appear in the strip; completing a refresh updates both timestamps; Firestore rules/schema validation are updated in the same change.

---

## 5. Caching, Persistence, Sharing & Monetization

### 5.1 Zero-Cost Caching for Common Explanations (`server.ts` + Firestore)

- [x] Cache `BeatTimeline` (and compressed audio in Cloud Storage) keyed by `(topicId, normalizedQuestion, labStateHash)`.
- [x] Scope first to common default-state requests: a topic's `sampleQuestion` and "Test misconception" pills with the default lab state.
- [x] Cached hits cost **$0 LLM/TTS** and should replay in **<150ms**, charging 0 or minimal credits.
- [x] **Acceptance:** cache reads/writes happen only server-side; cached timelines are re-validated against `BeatTimelineSchema`; keys exclude user-specific content and are invalidated when prompts, schemas, or model versions change; first request still uses the normal reserve → settle/refund path.

### 5.2 Sync Everything & Shareable Replay Links

- [x] **Sync Local-Only State to Firestore**
  - Sync `notesByTopic` and custom AI-generated topics (currently localStorage-only in `useLabStore.ts`) under:
    - `/users/{uid}/notes/{topicId}`
    - `/users/{uid}/custom_topics/{topicId}`
  - Accounts should work seamlessly across devices.
  - **Acceptance:** owner-only, verified-user, bounded-payload rules and server timestamps extend to the new collections; existing localStorage data migrates once on sign-in; a deterministic conflict policy is documented and tested.
- [x] **Save Lab State With Replays**
  - Store `initialLabSnapshot` inside `SavedLesson` (`src/lib/firestore-progress.ts`).
  - Replaying a saved lesson must reset the Python code / Math sliders to the exact state shown in the sketch.
  - **Acceptance:** saved lessons with the new field remain readable alongside legacy lessons; replay restores lab state before beat 1.
- [x] **Public Share Links (`/share/:lessonId`)**
  - Add a **"Share Sketch"** action that publishes a read-only replay URL for teachers/students.
  - **Security requirement:** do not loosen owner-only access on `/users/{uid}`. Publish an explicit, revocable read-only projection (or dedicated share collection/token) containing only the lesson replay and lab snapshot — never notes, email, ledger data, or other private profile fields. Unsharing must revoke access. [security_spec.md](./security_spec.md) and rules tests must be updated with this feature.

### 5.3 Pyodide Offline Service Worker & Keyboard Shortcuts

- [x] **Service Worker Caching for Pyodide**
  - Cache the Pyodide CDN WASM bundle in browser Cache Storage after first load so repeat visits boot Python in **<300ms** even offline.
  - **Acceptance:** cache is versioned; a failed/updated CDN fetch does not brick Python; clearing site data restores normal first-load behavior; the worker still posts `ready` exactly once per boot.
- [x] **Power-User Keyboard Shortcuts**

  | Shortcut | Action |
  | --- | --- |
  | `Cmd/Ctrl + Enter` | Run & Trace Python |
  | `←` / `→` | Step Back / Forward |
  | `Space` | Play / Pause Beat Player |

  - **Acceptance:** shortcuts are ignored while focus is in inputs, textareas, or content-editable elements; playing/pausing reflects actual player state; no conflict with existing text editing or button activation.

### 5.4 Automated AI Quality Gate (`tests/ai/prompt-eval.test.ts`)

Add an eval script that periodically tests `generateExplainBeats` and `generateCustomTopic` and verifies:

- [x] All `inkActions` stay within `[40..960, 40..560]` (no off-screen drawings).
- [x] Every `highlight.targetId` actually matches an earlier `draw_*` element `id`.
- [x] Every generated `assessmentCondition` is satisfiable in the target lab.

**Acceptance:** deterministic schema/target checks always run; live model evals are opt-in (require a configured API key) and report failing prompt/response pairs with actionable diagnostics without making the default `npm test` flaky or costly.

### 5.5 Paid Top-Ups & Subscriptions (Polar / Stripe)

- [x] Once server-side credit enforcement (firebase-admin, or the existing REST-based server accounting) is in place, add Polar or Stripe checkout and a webhook (`POST /api/webhooks/polar`, plus a Stripe counterpart if Stripe is chosen).
- [x] Verified purchases grant `purchase` millicredit entries into `credit_ledger`, supporting the transparent **$0.05 per credit** model referenced from Sketchd.
- [x] **Security acceptance:** webhook signatures are verified against raw bodies; events are idempotent so replays never double-grant; purchase amounts come only from server-side price metadata; only the server writes ledger/profile balances; `purchase` is added to the ledger schema, rules helpers, and credit math; clients can never create or edit ledger rows.

---

## 6. Recommended Build Order

To progress cleanly without getting bogged down:

1. **Foundation — P0/P1 bug fixes** `[x] Landed as baseline`
   - Pyodide boot timeout + scoped heap
   - InkCanvas replay/resume sync + audio fallback/unlock
   - Server-side Firebase token verification + server-owned credit accounting
2. **Perceived-quality jump** `[x] Landed`
   - SSE Beat Streaming (§3.2)
   - Sample Question Caching (§5.1)
   - Mobile Drawer Header `[x] Landed in baseline`
   - Firestore sync for Notes/Custom Topics (§5.2, first two items)
3. **Practice & curriculum depth** `[x] Landed`
   - Two-Stage Mastery (§4.2)
   - Marble `os-taxonomy` Adapter (§4.1)
   - Python Call Stack / Recursion + nested heap pointers (§1.1)
   - Next-lesson stepper, spaced repetition, prediction gate, "Why this line?" (§1.1, §4.3)
4. **New labs & monetization** `[x] Landed`
   - Lab 4 (Electronics & Logic Gates) and Lab 5 (Stats & Regression) (§2)
   - Wave 1 expansion (2026-12-16): Chemistry Bench (`chemistry-bench`), Ray Optics Bench (`ray-optics`), Probability & Bayes Studio (`probability-bayes`) — 11 labs total, 22 seed topics, zero new runtime dependencies.
   - Wave 2 expansion (2026-12-16): Linear Algebra Transform Lab (`linear-algebra`), Genetics & Pedigree Lab (`genetics`) — 13 labs total, 26 seed topics / 19 edges, zero new runtime dependencies.
   - Seed content expansion (2026-12-16): 36 additional seed topics (3 per specialized lab) — 13 labs total, 62 seed topics / 55 edges, zero new runtime dependencies.
   - Full portfolio expansion (2026-12-16): Digital Logic (`digital-logic`), Algorithms (`algorithms`), and SQL Query (`sql-query`) labs — 16 labs total. SQL runs `sql.js` (MIT) lazily in a Web Worker with a fixed in-memory database and query caps. 15 additional seed topics incl. 2 for `general-ink` — 79 seed topics / 67 edges.
   - Polar/Stripe billing (§5.5)
   - Remaining roadmap items: none from §1–§5 (all landed); follow-ups are new content domains, classroom layer, live-credential verification, and tooling (see `task_plan.md` / `docs/research/2026-12-16-lab-expansion-research.md`).

### 6.1 Implementation & Verification Notes (Landed)

- **Labs & curriculum:** `python-trace` (call-stack frames, nested heap refs, prediction gate, "Why This Line?"), `visual-math` calculus explorer, `physics-motion` collisions, `electronics-circuit`, `stats-data`, `music-theory`, `economics-sim`, `chemistry-bench` (ideal dilution/pH/titration), `ray-optics` (thin lens + screen focus), `probability-bayes` (Bayes + seeded simulation), `linear-algebra` (2×2 transforms, determinant/area, real eigenvectors, composition order), `genetics` (monohybrid Punnett crosses, seeded offspring simulation, autosomal recessive pedigree identification), `digital-logic` (AND/OR/NOT/NAND circuits, truth-table verification, XOR/half-adder/NAND-only conditions), `algorithms` (binary search, bubble sort, BFS traces with comparison/swap/visit counters), `sql-query` (fixed in-memory SQLite in a lazy worker; query analysis, result fixtures, 11 verbs), and `general-ink` are registered via manifest single source of truth (`src/labs/manifests.ts`) with deterministic condition verbs in `src/labs/condition-catalog.ts` and shared parser `src/labs/condition-expression.ts`. All 16 labs are lazy-loaded chunks and have seed-topic coverage (79 topics / 67 edges), including 2 `general-ink` seed topics. Covered by `tests/labs/` (including UI server-render/accessibility smoke tests and seed reachability), `tests/curriculum/`, and `tests/ai/`.
- **Ink & streaming:** new primitives (`draw_circle`, `draw_ellipse`, `draw_curve`, `strike_through`, `background_image`) exist in `src/engine/beat-schema.ts`, `primitives.ts`, and `InkCanvas.tsx`. `/api/tutor/explain` streams SSE (`lesson`, `beat`, `done`) with server-side reservation/refund/settle; client parser in `src/lib/sse.ts`. Covered by `tests/lib/sse.test.ts`, `tests/engine/`, and `tests/ai/prompt-eval.test.ts`.
- **Word timing & Live Voice:** `src/engine/audio/word-timing.ts` resolves `wordCue` timings with delay fallback; `src/engine/live-voice.ts` handles ephemeral-token sessions, interruption, and validated tool calls. Server mints ephemeral tokens without exposing credentials. Covered by `tests/engine/word-timing.test.ts` and `tests/engine/shortcuts.test.ts`.
- **Marble adapter:** `src/curriculum/marble-adapter.ts` auto-maps Mathematics/Computing/Physics/Science with deterministic `general-ink` fallback, summary/dedupe/cycle validation, and structured failures. Covered by `tests/curriculum/marble-adapter.test.ts`.
- **Mastery & spaced repetition:** `src/curriculum/mastery.ts` implements the two-stage gate and deterministic conceptual checks; `spaced-repetition.ts` schedules 2m → 30d reviews; UI stepper lives in `LearnWorkspacePage` and due-review strip in `KnowledgeTreePage`. Covered by `tests/curriculum/mastery.test.ts`, `tests/curriculum/spaced-repetition.test.ts`.
- **Cache, sync, replay & sharing:** explanation cache in `server/explanation-cache.ts` (default-state scope, TTL, schema revalidation); workspace conflict policy in `src/lib/workspace-merge.ts` with Firestore sync; saved lessons persist `initialLabSnapshot`; revocable public projections in `server/shares-server.ts` with separate ownership and client-deny rules. Covered by `tests/server/explanation-cache.test.ts`, `tests/server/shares.test.ts`, `tests/lib/workspace-merge.test.ts`, and `tests/firestore.rules.test.ts`.
- **Offline & shortcuts:** versioned Pyodide Service Worker in `public/pyodide-sw.js`, registered from `src/main.tsx`, and editor shortcuts in `src/engine/shortcuts.ts`. Covered by `tests/lib/service-worker.test.ts`, `tests/engine/shortcuts.test.ts`.
- **AI prompt eval:** deterministic gates in `src/ai/prompt-eval.ts` run from `tests/ai/prompt-eval.test.ts`; live model evaluation is opt-in through `npm run eval:prompts` (`scripts/run-prompt-evals.ts`) with `RUN_LIVE_PROMPT_EVALS=1` and `GEMINI_API_KEY`, reporting failing prompt/response pairs with issue paths and previews.
- **Billing:** server checkout redirects and raw-body-verified Polar/Stripe webhooks in `server.ts`; pure signature/purchase resolution in `src/billing/webhooks.ts`; purchase math in `src/billing/credit-math.ts`; idempotent `purchase` ledger grants in `server/credits-server.ts`. Covered by `tests/billing/webhooks.test.ts`, `tests/billing/credits.test.ts`, `tests/server/credits-server-purchase.test.ts`, and rules/blueprint tests.

---

## 7. Reference Platforms & Open-Source Curriculum

- **Sketchd** (Voice + Sketching + Interactive STEM Labs): <https://sketchd.ai/>
  - Beta Access Request: <https://sketchd.ai/start>
  - Sample Physics Lesson: <https://sketchd.ai/try/physics>
- **Marble `os-taxonomy`** (open-source knowledge tree & micro-topic dataset): <https://github.com/withmarbleapp/os-taxonomy>
- **Marble homepage:** <https://withmarble.com>
- **TeddyRook** (interactive Python textbook & execution visualizer): <https://teddyrookbook.com/>
- **PyRunner** (creator Samir Patel's companion project): <https://pyrunner.com>

---

## 8. Core Libraries, Frameworks & Runtimes (Used or Recommended)

| Library / Runtime | Role in InkLab | Links |
| --- | --- | --- |
| **Rough.js** | Hand-drawn SVG ink rendering (`InkCanvas`, `primitives.ts`); foundation for new circle/ellipse/curve primitives | <https://roughjs.com/> · <https://github.com/rough-stuff/rough> |
| **XState** | State machines and beat playback flow (`beat-machine.ts`, learn/playground pages) | <https://stately.ai/> |
| **Pyodide** | Browser WebAssembly Python runtime (`pyodide.worker.ts`); target of offline Service Worker caching | <https://pyodide.org/en/stable/> · CDN currently used: `https://cdn.jsdelivr.net/pyodide/v0.27.4/full/pyodide.mjs` |
| **Math.js** | Expression parsing and math evaluation in visual-math / physics labs | <https://mathjs.org/> · <https://github.com/josdejong/mathjs> |
| **Mafs** | Recommended interactive React math visualization for calculus/graph explorations | <https://mafs.dev/> · <https://github.com/stevenpetryk/mafs> |
| **TanStack Start** | Full-stack React framework used by Sketchd (reference architecture) | <https://tanstack.com/> |
| **Drizzle ORM** | TypeScript SQL ORM recommended for PostgreSQL if InkLab later moves beyond Firestore | <https://orm.drizzle.team/> |
