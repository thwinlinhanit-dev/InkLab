import { useCallback, useEffect, useImperativeHandle, useState, type Ref } from "react";
import { PenLine, RotateCcw } from "lucide-react";
import type { Topic } from "../../curriculum/schema.ts";
import type { LabController, LabStateSnapshot } from "../registry.ts";

export interface GeneralInkState {
  reflection: string;
  annotations: number;
}

export function createInitialGeneralInkState(cfg: Record<string, unknown>): GeneralInkState {
  return {
    reflection: typeof cfg.reflection === "string" ? cfg.reflection.slice(0, 2000) : "",
    annotations: typeof cfg.annotations === "number" ? Math.max(0, Math.floor(cfg.annotations)) : 0,
  };
}

/**
 * Deterministic mastery conditions for the general-ink fallback lab. The
 * reflection is written in the learner's own words, so every imported topic
 * still has a satisfiable, zero-cost Stage 1 check.
 */
export function evaluateGeneralInkCondition(state: GeneralInkState, expectedCondition: string): boolean {
  const trimmed = expectedCondition.trim();
  if (!trimmed) return false;
  if (trimmed.includes("&&")) {
    return trimmed.split("&&").every((part) => evaluateGeneralInkCondition(state, part.trim()));
  }
  if (trimmed.includes("||")) {
    return trimmed.split("||").some((part) => evaluateGeneralInkCondition(state, part.trim()));
  }
  const [kind, rawArg = ""] = trimmed.split(":");
  const length = state.reflection.trim().length;
  if (kind === "reflection_written") return length >= 20;
  if (kind === "reflection_gte") return length >= Number(rawArg || 20);
  if (kind === "annotations_gte") return state.annotations >= Number(rawArg || 1);
  return false;
}

interface GeneralInkLabProps {
  topic: Topic;
  ref?: Ref<LabController>;
  onStateChange?: (snapshot: LabStateSnapshot) => void;
}

export function GeneralInkLab({ topic, ref, onStateChange }: GeneralInkLabProps) {
  const cfg = topic.initialLabConfig ?? {};
  const [state, setState] = useState<GeneralInkState>(() => createInitialGeneralInkState(cfg));
  const [lastAction, setLastAction] = useState("loaded_topic");

  const buildSnapshot = useCallback(
    (): LabStateSnapshot => ({
      labId: "general-ink",
      summaryText: `Reflection (${state.reflection.trim().length} chars): ${state.reflection.trim().slice(0, 160) || "empty"}`,
      structuredState: { ...state, topicId: topic.id },
      lastUserAction: lastAction,
      error: null,
    }),
    [state, lastAction, topic.id],
  );

  useEffect(() => {
    onStateChange?.(buildSnapshot());
  }, [buildSnapshot, onStateChange]);

  useImperativeHandle(
    ref,
    () => ({
      executeCommand(action: string, payload: Record<string, unknown>) {
        setLastAction(`labCommand:${action}`);
        if (action === "set_reflection" && typeof payload.reflection === "string") {
          setState((prev) => ({ ...prev, reflection: String(payload.reflection).slice(0, 2000) }));
        } else if (action === "restore_snapshot") {
          const snapshotPayload =
            payload.snapshot && typeof payload.snapshot === "object"
              ? (payload.snapshot as { structuredState?: Record<string, unknown> })
              : null;
          const restored = snapshotPayload?.structuredState ?? payload;
          setState(createInitialGeneralInkState(restored));
        }
      },
      getSnapshot: buildSnapshot,
      checkCondition(expectedCondition: string) {
        return evaluateGeneralInkCondition(state, expectedCondition);
      },
    }),
    [buildSnapshot, state],
  );

  const updateReflection = (value: string) => {
    setState((prev) => ({ ...prev, reflection: value.slice(0, 2000) }));
    setLastAction("edited_reflection");
  };

  return (
    <div className="flex flex-col gap-4 w-full">
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
            <PenLine className="w-3.5 h-3.5 text-sky-600" />
            General Ink Reflection
          </div>
          <button
            type="button"
            onClick={() => {
              setState(createInitialGeneralInkState(cfg));
              setLastAction("reset_reflection");
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
        </div>
        <p className="text-xs text-slate-600 leading-relaxed">
          {topic.assessmentPrompt}
        </p>
        <textarea
          value={state.reflection}
          onChange={(e) => updateReflection(e.target.value)}
          rows={7}
          placeholder="Explain the idea in your own words, or describe what you notice in the annotated image..."
          aria-label="Reflection notes"
          className="w-full text-sm leading-relaxed px-3 py-2.5 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500 resize-y"
        />
        <div className="flex items-center justify-between text-[11px] text-slate-500">
          <span>{state.reflection.trim().length} characters written</span>
          <span className="font-mono">{topic.assessmentCondition}</span>
        </div>
      </div>
    </div>
  );
}
