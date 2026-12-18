import { useId } from "react";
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
  const uid = useId();
  const statusId = `${uid}-status`;
  const explanationId = `${uid}-explanation`;
  return (
    <section
      className="space-y-3 rounded-xl border border-primary-200 bg-primary-50/70 p-4 sm:p-5"
      aria-label={eyebrow}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-primary-950">{eyebrow}</h2>
        {answered ? (
          <span
            id={statusId}
            role="status"
            aria-live="polite"
            className={`text-xs font-semibold ${
              isCorrect ? "text-success-700" : "text-warning-800"
            }`}
          >
            {isCorrect
              ? "Prediction confirmed - lab unlocked"
              : "Prediction recorded - test it in the lab to see why"}
          </span>
        ) : (
          <span className="text-xs font-medium text-primary-800">{lockedHint}</span>
        )}
      </div>
      <p className="text-sm leading-relaxed text-slate-900">{check.question}</p>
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
              aria-describedby={
                answered ? `${statusId}${check.explanation ? ` ${explanationId}` : ""}` : undefined
              }
              onClick={() => onAnswer(idx)}
              className={`min-h-10 max-w-full rounded-lg border px-3 py-2 text-left text-xs font-medium leading-relaxed transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus motion-reduce:transition-none ${
                answered && isAnswer
                  ? "border-success-300 bg-success-50 text-success-950"
                  : answered && isPicked
                    ? "border-warning-300 bg-warning-50 text-warning-950"
                    : "border-primary-200 bg-white text-slate-800 hover:border-primary-400 disabled:opacity-80"
              }`}
            >
              <span className="mr-1 font-semibold" aria-hidden="true">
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
        <p id={explanationId} className="text-xs leading-relaxed text-primary-900">
          {check.explanation}
        </p>
      ) : null}
    </section>
  );
}
