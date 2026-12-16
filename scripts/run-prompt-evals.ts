import "dotenv/config";
import { isLivePromptEvalEnabled, runLivePromptEvals, type LivePromptEvalCase } from "../src/ai/prompt-eval.ts";
import { SEED_TOPICS } from "../src/curriculum/seed/topics.ts";

/**
 * Opt-in live AI quality gate:
 *   RUN_LIVE_PROMPT_EVALS=1 GEMINI_API_KEY=... npm run eval:prompts
 *
 * Default `npm test` runs only deterministic prompt/target/condition validation.
 */
async function main(): Promise<void> {
  if (!isLivePromptEvalEnabled()) {
    console.log(
      "Live prompt evals skipped (opt-in only). Set RUN_LIVE_PROMPT_EVALS=1 and GEMINI_API_KEY to run them.",
    );
    return;
  }

  const sampleTopic = SEED_TOPICS[0];
  const cases: LivePromptEvalCase[] = [
    {
      id: "explain-default-lab",
      kind: "explain",
      prompt: "Explain why two arrows can point to the same heap object.",
      topic: sampleTopic,
      question: sampleTopic.sampleQuestion ?? "Why does this lab behave this way?",
      labSnapshot: {
        labId: sampleTopic.labId,
        summaryText: "Initial lab state with default controls.",
        structuredState: sampleTopic.initialLabConfig,
      },
    },
    {
      id: "topic-default",
      kind: "topic",
      prompt: "Explain why a loop variable is rebound on every iteration.",
    },
  ];

  const report = await runLivePromptEvals(cases, { force: true });
  console.log(`Prompt evals: ${report.passed}/${report.attempted} passed.`);
  for (const failure of report.failures) {
    console.error(failure.diagnostic);
  }
  if (report.failures.length > 0) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error("Prompt eval runner crashed:", error);
  process.exitCode = 1;
});
