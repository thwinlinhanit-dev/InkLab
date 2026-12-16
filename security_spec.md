# Security Specification — InkLab Firestore Rules & Server Trust Boundaries

## Data Invariants
1. **Strict Ownership**: Every document under `/users/{userId}` (profile, `mastery`, `credit_ledger`, `saved_lessons`, `notes`, `custom_topics`) can only be read or written by the authenticated verified user whose `request.auth.uid == userId` (profile `get` requires the owner; profile updates require a verified owner).
2. **No Blanket User Enumeration**: `/users` supports `get` only for the owner; `list` on `/users` is strictly denied to prevent PII (`email`) exposure. Notes and custom topics inherit the same owner-only `list` constraint (`resource.data.userId == request.auth.uid`).
3. **Immutable Ownership & Creation Timestamps**: `uid` / `userId`, `topicId`, `topicSlug`, and `createdAt` cannot be altered after creation. Updates to mastery, notes, and custom topics may only change the explicitly allowed mutable keys plus `updatedAt`.
4. **Server-Time Integrity**: All client-written `createdAt` and `updatedAt` fields must equal `request.time`; mastery scheduling timestamps (`lastMasteredAt`, `nextReviewAt`) must be bounded ISO-8601 UTC strings.
5. **Terminal State Locking on Credit Ledger**: Once a `credit_ledger` entry reaches `SETTLED` or `REFUNDED`, no further updates are permitted. Client `create`/`update`/`delete` on `credit_ledger` remain unconditionally `false`; all rows (including `purchase` grants) are written by the server.
6. **Bounded Payloads**: Every string field enforces `.size()` limits and every array (`evidencePassed`, `beats`, `dependencies`, snapshot lists) enforces `.size() <= MAX`. Notes are capped at 8,000 characters; custom-topic dependencies at 10; saved lessons and beat timelines at 8 beats; learner image data URLs at 900,000 characters.
7. **Global Default Deny**: `match /{document=**}` denies all reads/writes. New collections must be explicitly opened with owner-verified rules or remain server-only.

## Public Share Projection (`/public_shares/{shareId}`, `/share_ownership/{shareId}`)
- Owner-only access on `/users/{userId}` is **never** relaxed for sharing. Public replay links use a dedicated, explicit, revocable projection.
- Firestore rules deny all client `read`/`write` on `public_shares` and `share_ownership`. Only server API routes (Admin-authenticated Firestore REST) publish, read, and revoke them.
- `POST /api/shares` requires a verified Firebase ID token and accepts a bounded `{topicTitle, timeline, initialLabSnapshot?}` body. The server builds the projection; clients cannot specify `ownerUid`, `shareId`, or arbitrary fields.
- The publicly served `public_shares/{shareId}` document contains only `shareId`, `published`, `revoked`, `projectionJson`, `createdAt`, `updatedAt`. The owner uid lives only in `share_ownership/{shareId}` so the public document can never leak it.
- `projectionJson` contains only `{shareId, version, topicTitle, lessonTitle, beats, initialLabSnapshot?, publishedAt}`:
  - `background_image` ink actions (learner-uploaded images) and any `data:` URLs are dropped.
  - Audio blobs (`audioBase64`), notes, email, uid/owner ids, credits, ledger data, tokens, secrets, API keys, auth/cookie/password fields, images/photos/data URLs are stripped from snapshots.
  - Snapshot strings are truncated to 600 chars, arrays to 60 items, nesting deeper than 4 levels is dropped, `summaryText` to 400 chars, beats to 8, actions per beat to 10, and the serialized projection is capped at `MAX_SHARE_PROJECTION_CHARS = 700,000`.
  - Invalid timelines are rejected before publishing.
- `GET /api/shares/:shareId` is public, returns `Cache-Control: no-store`, and returns `404` for invalid ids, missing docs, `revoked === true`, `published !== true`, corrupt JSON, mismatched `shareId`, or projections failing current `BeatTimelineSchema` re-validation.
- `DELETE /api/shares/:shareId` requires auth and checks `share_ownership.ownerUid === requester uid`; non-owners receive `403`, missing shares `404`, and revocation marks `published: false, revoked: true` so subsequent public reads fail. Revocation is repeatable (`already_revoked`).

## Billing & Credit Ledger Invariants
- Clients can never create, update, or delete `credit_ledger` rows or alter `creditBalanceMillicredits`; profile updates are limited to `displayName` and `updatedAt` (owner + verified email only).
- AI routes reserve credits server-side before work, settle with actual usage on success, and refund on failure or aborted streams. Cached explanation hits stream completion with zero usage and do not reserve credits.
- `LedgerKind` includes `purchase`; purchase rows are `SETTLED` with `estimatedMillicredits` set to the verified requested grant and `actualMillicredits` to the amount actually credited after the 100,000 millicredit balance cap.
- **Checkout**: `POST /api/billing/checkout` requires auth and builds provider redirect URLs server-side from environment-configured product/price IDs and `APP_ORIGIN`. Clients choose only provider (`polar`/`stripe`) and pack (`starter`/`popular`/`pro`); they never submit amounts or credits.
- **Webhook verification**: `POST /api/webhooks/polar` and `/api/webhooks/stripe` verify signatures against the exact raw request body **before** JSON parsing.
  - Polar: Standard Webhooks headers `webhook-id`, `webhook-timestamp`, `webhook-signature` over `${id}.${timestamp}.${rawBody}`; secret supports `polar_whs_`/`whsec_` base64 or raw bytes; timestamps outside ±5 minutes are rejected.
  - Stripe: `Stripe-Signature: t=<unix>,v1=<hex>[,v1=...]` over `${t}.${rawBody}` using HMAC-SHA256; timestamps outside ±5 minutes are rejected.
  - Comparisons are constant-time and malformed JSON is rejected after signature verification.
- **Grant resolution**: only Polar `order.paid`, Stripe `checkout.session.completed` with `payment_status === "paid"`, and Stripe `invoice.paid` can grant credits. The recipient uid must be a valid bounded identifier from trusted provider metadata/customer fields. Credits come from server-side mapped product/price metadata when present, otherwise from the verified provider amount at $0.05/credit (`calculatePurchaseMillicredits`, 20 millicredits per cent). Arbitrary `metadata.credits` values are ignored.
- **Idempotency**: the ledger document id is derived as `purchase_` + SHA-256(`${provider}:${eventId}`) (first 48 hex chars). The grant atomically updates the profile balance (with Firestore `updateTime` precondition) and creates the ledger row with `currentDocument.exists: false`. A replayed or concurrent delivery loses the commit precondition and never double-grants; replays return `alreadyProcessed: true` without writing.

## Synced Workspace, Mastery, Saved Replays & Learner Images
- `/users/{uid}/notes/{topicId}`: owner-only verified create/update; `note` is a string ≤ 8,000 chars, keys limited to `userId`, `topicId`, `note`, `createdAt`, `updatedAt`; `createdAt`/`updatedAt` equal `request.time`; `topicId` matches the document id and `isValidTopicKey`.
- `/users/{uid}/custom_topics/{topicId}`: owner-only verified create/update; `topic` must be an InkLab `TopicSchema`-shaped map with `labId` among every lab in `LAB_IDS` (currently the 13 labs listed in `firestore.rules`), `subject` among `python/math/science/cs/general`, bounded required strings/lists, and `dependencies` list ≤ 10. `userId`/`topicId`/`createdAt` are immutable; updates may only change `topic`, `dependencies`, `updatedAt`.
- **Sync conflict policy** (`src/lib/workspace-merge.ts`): when both local and remote have content for a note or custom topic id, server state wins. Local content is uploaded only when the server has nothing non-blank for that key. Dependencies merge by `${prerequisiteId}->${topicId}`. Local-only data migrates once on sign-in (`inklab.sync.migrated.v1.<uid>`).
- **Mastery** (`TopicMastery`): existing records without scheduling fields remain valid. Optional `lastMasteredAt` / `nextReviewAt` are bounded ISO-8601 strings and `reviewCount` is an int 0..1000; updates may change status/evidence/failed attempts/scheduling fields plus `updatedAt`. Mastery is awarded only after both the lab condition and conceptual check pass; AI grading failures never unlock mastery.
- **Saved lessons** (`SavedLesson`): `initialLabSnapshot` is optional so legacy lessons remain readable; when present `isValidLabSnapshot` requires a bounded map (`labId`, `summaryText` ≤ 400, `structuredState` map) and permits only `lastUserAction` (≤ 100) and `error` as extra keys.
- **Learner image annotation**: images are learner-owned data URLs accepted only for png/jpeg/webp/gif and bounded to `MAX_LEARNER_IMAGE_DATA_URL_CHARS = 900,000`; larger photos are downscaled/re-encoded in the browser. Images are never persisted to Firestore notes, sent to other users, or copied into public shares. AI models are never allowed to emit `background_image` (enforced by the prompt-eval privacy check and the Live Voice tool-call validator). `background_image` is stripped from public projections.

## AI Routes, Live Voice, Streaming & Caching
- AI explain/hint/topic/live-token/grade endpoints require a verified Firebase ID token (except explicitly local-dev anonymous mode where configured) and never expose server API keys to the browser.
- **Text provider selection** is server-side: `gemini` remains the default when `GEMINI_API_KEY` is set, while `LLM_PROVIDER=openai-compatible` (Ollama/OpenRouter/Groq/LM Studio) or `LLM_PROVIDER=pi` can run free. Provider API keys stay in the server environment, are sent only to the configured endpoint, and provider error text is truncated and redacted (`sk-*`, `Bearer *`) before it reaches a response or log.
- **Pi CLI bridge** is local-only: it refuses to run when `NODE_ENV=production` unless `ALLOW_PI_CLI=true`, spawns Pi with tools/extensions/MCP/skills/context files disabled in an empty temporary working directory, passes prompts on stdin instead of the command line, and validates the assistant JSON with the same Zod schemas and one-repair loop as every other provider.
- When Gemini TTS is unavailable (keyless free mode), beats fall back to the browser's `speechSynthesis`; no audio bytes are fabricated or billed, and the silent timer remains the final fallback.
- `/api/tutor/explain` streams SSE (`lesson`, per-beat `beat`, `done`); reservation happens before streaming begins, aborted/failed streams refund the reservation, and successful streams settle actual usage. Partial beat updates never reset playback.
- Live Voice: the server mints an ephemeral Gemini token with `uses: 1`, a 30-minute expiry, a 60-second new-session window, locked `liveConnectConstraints` (audio modality, system instruction, tools). Tool calls (`apply_ink_actions`, `run_lab_command`) are validated against the same schemas as the beat pipeline; `apply_ink_actions` rejects `background_image` and caps actions per call; interruption stops playback and ink.
- Explanation cache: reads/writes occur only server-side; keys hash prompt/schema/model version, `topicId`, normalized question, and structured lab state — never user ids, emails, or notes. Only default-state `sampleQuestion` / misconception requests are cacheable; learner-specific state, uploaded images, or non-default actions bypass caching. Cached timelines are re-validated with `BeatTimelineSchema` on read and write; invalid cached entries are never served.
- Prompt eval: deterministic schema/target/bounds/condition checks run always; live model calls are opt-in (`RUN_LIVE_PROMPT_EVALS=1` plus configured `GEMINI_API_KEY`) and never part of default `npm test`.

## Dirty Dozen Adversarial Payloads (Extended)
1. Unauthenticated read/write on `/users/u1`.
2. Cross-user read/write (`uid = u2` accessing `/users/u1/mastery/python-list-aliasing`).
3. Unverified email write (`email_verified == false`).
4. Shadow field injection (`isAdmin: true` on `/users/u1`).
5. Identity spoofing (`userId: "other_user"` inside `/users/u1/mastery/python-list-aliasing`).
6. Oversized path ID poisoning (`topicSlug` > 128 chars or containing invalid symbols).
7. Timestamp forgery (`createdAt` != `request.time`).
8. Mutating `createdAt` or `uid` on update.
9. Re-opening a `SETTLED` or `REFUNDED` credit ledger entry.
10. Negative `creditBalanceMillicredits` or negative `actualMillicredits`.
11. Unbounded `evidencePassed` list (> 20 items) or `beats` list (> 8 items).
12. `list` scraping on `/users` collection or `/users/u1/credit_ledger` by another user.
13. Direct client `get`/`list`/`write` on `/public_shares/{id}` or `/share_ownership/{id}` (denied; public replay only via server API).
14. Forging or replaying a webhook with a bad signature, stale timestamp, unsigned raw JSON, or replayed `eventId` (rejected/no double grant).
15. Checkout metadata tampering (`metadata.credits`, price/amount overrides) or unpaid/incomplete Stripe sessions (ignored server-side).
16. Publishing a share containing `background_image`, `audioBase64`, notes, email, uid, credit/ledger fields, tokens/secrets, or oversized projection (stripped/rejected).
17. Reading a revoked/unpublished share or guessing invalid share ids (server returns 404 and no-store).
18. Forging `userId`/`topicId`, oversized note (> 8000), oversized/invalid `custom_topics` dependencies, or injecting unknown fields into `notes`, `custom_topics`, `saved_lessons.initialLabSnapshot`, or mastery scheduling fields (rules reject).
19. Cross-user `list` on `/users/u1/notes` or `/users/u1/custom_topics` (owner-only list scoped by `resource.data.userId`).

## Related Specifications
- [Product Roadmap Specification](./roadmap_spec.md) — feature checklist; new features must preserve all invariants above and update this document, `firestore.rules`, `firebase-blueprint.json`, and the rules tests together.
- `tests/firestore.rules.test.ts` asserts the rules/blueprint invariants; `tests/billing/`, `tests/server/`, `tests/lib/`, `tests/curriculum/`, `tests/engine/`, `tests/ai/prompt-eval.test.ts`, and `tests/ai/providers.test.ts` cover deterministic security/behavior checks. Live Gemini/Firestore/billing integration checks remain credential-dependent; the Pi and OpenAI-compatible adapters are unit-tested with mocked HTTP/CLI boundaries.
