import type { PredictionCheck } from "../curriculum/schema.ts";

interface PredictionGateProps {
  check: PredictionCheck;
  answer: number | null;
  onAnswer: (index: number) => void;
  /** Optional label override (Python Trace uses "Predict Before Running"). */
  eyebrow?: string;
  lockedHint?: string;
}

/**
 * Shared prediction-before-observation gate used by the workspace shell for
 * every lab topic with a predictionCheck. Controlled by the workspace so the
 * answer stays per-topic UI state and is never persisted.
 */
export function PredictionGate({
  check,
  answer,
  onAnswer,
  eyebrow = "Predict Before Exploring",
  lockedHint = "Pick an answer to unlock the interactive lab",
}: PredictionGateProps) {
  const answered = answer !== null;
  const isCorrect = answer === check.correctIndex;
  return (
    <section
      className="border border-violet-200 rounded-xl bg-violet-50/70 p-4 space-y-2.5"
      aria-label={eyebrow}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xs font-semibold text-violet-950">{eyebrow}</h2>
        {answered ? (
          <span
            role="status"
            aria-live="polite"
            className={`text-xs font-semibold ${isCorrect ? "text-emerald-700" : "text-amber-800"}`}
          >
            {isCorrect
              ? "Prediction confirmed - lab unlocked"
              : "Prediction recorded - test it in the lab to see why"}
          </span>
        ) : (
          <span className="text-[11px] text-violet-700">{lockedHint}</span>
        )}
      </div>
      <p className="text-sm text-slate-800">{check.question}</p>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Prediction options">
        {check.options.map((option, idx) => {
          const isPicked = answer === idx;
          const isAnswer = idx === check.correctIndex;
          return (
            <button
              key={`${idx}-${option}`}
              type="button"
              disabled={answered}
              aria-pressed={isPicked}
              onClick={() => onAnswer(idx)}
              className={`min-h-9 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors motion-reduce:transition-none text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600 ${
                answered && isAnswer
                  ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                  : answered && isPicked
                    ? "border-amber-300 bg-amber-50 text-amber-900"
                    : "border-violet-200 bg-white text-slate-800 hover:border-violet-400 disabled:opacity-70"
              }`}
            >
              <span className="font-semibold mr-1" aria-hidden="true">
                {String.fromCharCode(65 + idx)}.
              </span>
              {option}
              {answered && isPicked ? <span className="sr-only"> (your answer)</span> : null}
              {answered && isAnswer ? <span className="sr-only"> (correct answer)</span> : null}
            </button>
          );
        })}
      </div>
      {answered && check.explanation ? (
        <p className="text-xs text-violet-900/80">{check.explanation}</p>
      ) : null}
    </section>
  );
}
