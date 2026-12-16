<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/505f4bf0-af15-4665-81d2-dc05bb916e84

## Run Locally

**Prerequisites:** Node.js

1. Install dependencies:
   `npm install`
2. Copy `.env.example` to `.env`
3. Choose an AI provider (all text features work with any of them):
   - **Gemini (default, best quality, Live Voice + TTS):** set `GEMINI_API_KEY`
     from https://aistudio.google.com/apikey.
   - **Fully local and free (Ollama):** install https://ollama.com, run
     `ollama pull qwen3:8b`, then set `LLM_PROVIDER="openai-compatible"`,
     `LLM_BASE_URL="http://localhost:11434"`, and `LLM_MODEL="qwen3:8b"`.
     No API key or billing is required.
   - **Free cloud (OpenRouter or Groq):** point `LLM_BASE_URL` at
     `https://openrouter.ai/api/v1` or `https://api.groq.com/openai/v1`, set
     `LLM_MODEL` and `LLM_API_KEY`, and use `LLM_JSON_MODE="off"` for strict
     free models. Free tiers have rate limits and rotate their catalogs.
   - **Local Pi CLI bridge (optional):** set `LLM_PROVIDER="pi"` and
     `PI_MODEL="openrouter/nvidia/nemotron-3-ultra-550b-a55b:free"` to reuse
     your local Pi login. See the comments in `.env.example`.
   Without `GEMINI_API_KEY`, beat narration uses the browser's speech synthesis
   and the silent-timer fallback still applies when speech is unavailable or
   muted. Explaining, hints, grading, and custom topics run through the
   configured provider at $0.
4. Run the app:
   `npm run dev`

Firebase/Firestore sync, server-owned credits, and Polar/Stripe checkout are
optional. Without them the app runs locally as a signed-out learner and all
labs and AI features still work. Firebase Spark (free) is enough for account
sync; checkout stays unconfigured until `POLAR_*` or `STRIPE_*` variables are
set.

Safety defaults: `ALLOW_ANON_LOCAL_AI=true` permits unauthenticated AI routes
only when `NODE_ENV !== "production"`. The Pi bridge runs locally with tools,
extensions, MCP, skills, and context files disabled, and refuses to run in
production unless `ALLOW_PI_CLI=true` on a trusted server.

## Checks

```sh
npm run typecheck
npm test          # deterministic and free; no model calls
npm run build
```

Live model evals remain opt-in: `RUN_LIVE_PROMPT_EVALS=1 npm run eval:prompts`
(with `GEMINI_API_KEY`).

## Specifications

- [Security specification](./security_spec.md) — Firestore ownership, server-owned credit ledger, and adversarial-payload invariants.
- [Product roadmap specification](./roadmap_spec.md) — proposed lab upgrades, domain labs, ink/streaming/voice features, curriculum integration, caching, persistence, sharing, quality gates, and monetization.
