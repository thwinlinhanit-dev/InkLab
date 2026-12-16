import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { Play, RotateCcw, SkipBack, SkipForward, CheckCircle2, AlertTriangle } from "lucide-react";
import type { Topic } from "../../curriculum/schema.ts";
import type { LabController, LabStateSnapshot } from "../registry.ts";
import { MemoryDiagram } from "./MemoryDiagram.tsx";
import { runLocalPythonFallback } from "./fallback-tracer.ts";
import { evaluatePythonCondition, type TraceStep } from "./trace-types.ts";

interface PythonTraceLabProps {
  topic: Topic;
  ref?: Ref<LabController>;
  onStateChange?: (snapshot: LabStateSnapshot) => void;
  /** Called when the learner clicks the in-lab "Why this line?" button. */
  onAskWhyLine?: (question: string) => void;
}

export function PythonTraceLab({ topic, ref, onStateChange, onAskWhyLine }: PythonTraceLabProps) {
  const initialCode =
    typeof topic.initialLabConfig?.code === "string"
      ? topic.initialLabConfig.code
      : `a = [1, 2]\nb = a\nb.append(3)\nprint(a)`;
  const predictionCheck = topic.predictionCheck;
  const predictionRequired = Boolean(predictionCheck);

  const [code, setCode] = useState(initialCode);
  const [steps, setSteps] = useState<TraceStep[]>([]);
  const [stepIdx, setStepIdx] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastAction, setLastAction] = useState<string>("loaded_topic");
  const [predictionAnswer, setPredictionAnswer] = useState<number | null>(null);
  const predictionAnswered = !predictionRequired || predictionAnswer !== null;
  const workerRef = useRef<Worker | null>(null);
  const workerBootRef = useRef<Promise<void> | null>(null);
  const reqIdRef = useRef(0);

  // Keep the inspected step index valid whenever the trace step list shrinks/changes.
  useEffect(() => {
    setStepIdx((prev) => {
      const maxIdx = steps.length > 0 ? steps.length - 1 : 0;
      return Math.min(Math.max(0, prev), maxIdx);
    });
  }, [steps]);

  const getReadyWorker = useCallback((): { worker: Worker; ready: Promise<void> } => {
    if (!workerRef.current) {
      const worker = new Worker(
        new URL("./worker/pyodide.worker.ts", import.meta.url),
        { type: "module" },
      );
      workerRef.current = worker;

      let bootPromise: Promise<void>;
      bootPromise = new Promise<void>((resolve, reject) => {
        const cleanupBootListeners = () => {
          clearTimeout(bootTimeout);
          worker.removeEventListener("message", onBootMessage);
          worker.removeEventListener("error", onBootError);
        };
        const onBootMessage = (ev: MessageEvent) => {
          if (ev.data?.type === "ready") {
            cleanupBootListeners();
            resolve();
          }
        };
        const onBootError = (ev: ErrorEvent) => {
          cleanupBootListeners();
          worker.terminate();
          if (workerRef.current === worker) workerRef.current = null;
          if (workerBootRef.current === bootPromise) workerBootRef.current = null;
          reject(new Error(ev.message || "Pyodide worker failed to boot."));
        };
        const bootTimeout = setTimeout(() => {
          cleanupBootListeners();
          worker.terminate();
          if (workerRef.current === worker) workerRef.current = null;
          if (workerBootRef.current === bootPromise) workerBootRef.current = null;
          reject(new Error("Pyodide WASM boot timed out after 20000ms."));
        }, 20000);

        worker.addEventListener("message", onBootMessage);
        worker.addEventListener("error", onBootError);
      });
      workerBootRef.current = bootPromise;
    }
    return { worker: workerRef.current, ready: workerBootRef.current! };
  }, []);

  const runTrace = useCallback(async (sourceCode: string, targetLine?: number) => {
    setIsRunning(true);
    setError(null);
    const currentId = ++reqIdRef.current;

    // Instant deterministic trace first so UI never feels sluggish, then upgrade with Pyodide Worker if available
    const quickFallback = runLocalPythonFallback(sourceCode);
    if (!quickFallback.error && quickFallback.steps.length > 0) {
      setSteps(quickFallback.steps);
      if (targetLine !== undefined) {
        const matchIdx = quickFallback.steps.findIndex((s) => s.lineNumber >= targetLine);
        setStepIdx(matchIdx >= 0 ? matchIdx : 0);
      } else {
        setStepIdx(0);
      }
    }

    try {
      const { worker, ready } = getReadyWorker();
      // Wait for the Pyodide WASM boot (20s budget) before starting the per-run timer.
      await ready;
      if (currentId !== reqIdRef.current) return;

      const pyResult = await new Promise<{
        ok: boolean;
        result?: { steps: TraceStep[]; error: string | null };
        error?: string;
      }>((resolve) => {
        let settled = false;
        const cleanup = () => {
          clearTimeout(execTimeout);
          worker.removeEventListener("message", onMsg);
        };
        const onMsg = (ev: MessageEvent) => {
          if (ev.data?.id !== currentId || settled) return;
          settled = true;
          cleanup();
          resolve(ev.data);
        };
        // Per-execution timeout starts only once execution is actually posted
        // to the already-booted worker.
        const execTimeout = setTimeout(() => {
          if (settled) return;
          settled = true;
          cleanup();
          worker.terminate();
          if (workerRef.current === worker) workerRef.current = null;
          workerBootRef.current = null;
          resolve({
            ok: false,
            error: "Execution timed out after 2000ms (possible infinite loop).",
          });
        }, 2000);

        worker.addEventListener("message", onMsg);
        worker.postMessage({ id: currentId, code: sourceCode, maxSteps: 500 });
      });

      if (currentId !== reqIdRef.current) return;

      if (pyResult.ok && pyResult.result) {
        if (pyResult.result.steps.length > 0) {
          const nextSteps = pyResult.result.steps;
          setSteps(nextSteps);
          if (targetLine !== undefined) {
            const matchIdx = nextSteps.findIndex((s) => s.lineNumber >= targetLine);
            setStepIdx(matchIdx >= 0 ? matchIdx : 0);
          }
        }
        if (pyResult.result.error) {
          setError(pyResult.result.error);
        }
      } else if (quickFallback.error || quickFallback.steps.length === 0) {
        setError(pyResult.error || quickFallback.error || "Unable to trace Python snippet.");
      }
    } catch (err) {
      if (currentId !== reqIdRef.current) return;
      if (quickFallback.error || quickFallback.steps.length === 0) {
        setError(
          err instanceof Error && err.message
            ? err.message
            : quickFallback.error || "Unable to trace Python snippet.",
        );
      }
    } finally {
      if (currentId === reqIdRef.current) {
        setIsRunning(false);
      }
    }
  }, [getReadyWorker]);

  useEffect(() => {
    setCode(initialCode);
    setSteps([]);
    setStepIdx(0);
    setError(null);
    setPredictionAnswer(null);
    setLastAction("loaded_topic");
    if (!predictionRequired) {
      void runTrace(initialCode, 1);
    }
    return () => {
      workerRef.current?.terminate();
      workerRef.current = null;
      workerBootRef.current = null;
    };
  }, [topic.id, initialCode, predictionRequired, runTrace]);

  const answerPrediction = (index: number) => {
    if (predictionAnswer !== null) return;
    setPredictionAnswer(index);
    setLastAction(`prediction:${index === predictionCheck?.correctIndex ? "correct" : "check"}`);
    void runTrace(code, 1);
  };

  const currentStep = steps[stepIdx];

  const buildSnapshot = useCallback((): LabStateSnapshot => {
    const localsSummary = currentStep
      ? Object.entries(currentStep.locals)
          .map(([k, id]) => `${k} -> ${id} (${currentStep.heap[id]?.repr ?? "?"})`)
          .join("; ")
      : "No trace step yet";

    return {
      labId: "python-trace",
      summaryText: currentStep
        ? `Line ${currentStep.lineNumber} (step ${stepIdx + 1}/${steps.length}): ${localsSummary || "empty frame"}. Stdout: "${currentStep.stdout.trim()}"`
        : "No trace executed yet.",
      structuredState: {
        code,
        stepIndex: stepIdx,
        totalSteps: steps.length,
        lineNumber: currentStep?.lineNumber ?? null,
        locals: currentStep?.locals ?? {},
        frames: currentStep?.frames ?? [],
        heap: currentStep?.heap ?? {},
        stdout: currentStep?.stdout ?? "",
        error,
      },
      lastUserAction: lastAction,
      error,
    };
  }, [code, currentStep, error, lastAction, stepIdx, steps.length]);

  useEffect(() => {
    onStateChange?.(buildSnapshot());
  }, [buildSnapshot, onStateChange]);

  useImperativeHandle(
    ref,
    () => ({
      executeCommand(action: string, payload: Record<string, unknown>) {
        setLastAction(`labCommand:${action}`);
        if (action === "restore_snapshot") {
          const snapshotPayload =
            payload.snapshot && typeof payload.snapshot === "object"
              ? (payload.snapshot as { structuredState?: Record<string, unknown> })
              : null;
          const restored = snapshotPayload?.structuredState
            ? snapshotPayload.structuredState
            : payload;
          if (typeof restored.code === "string") {
            const restoredCode = restored.code;
            setCode(restoredCode);
            const targetStep =
              typeof restored.stepIndex === "number" ? restored.stepIndex : 0;
            void runTrace(restoredCode, 1).then(() => {
              if (targetStep > 0) {
                setStepIdx((i) => Math.max(i, targetStep));
              }
            });
          }
          return;
        }
        if (!predictionAnswered) return;
        if (action === "load_code" && typeof payload.code === "string") {
          const nextCode = payload.code;
          setCode(nextCode);
          void runTrace(nextCode);
        } else if (action === "run_trace") {
          void runTrace(code);
        } else if (action === "step_to_line" && typeof payload.line === "number") {
          const idx = steps.findIndex((s) => s.lineNumber >= (payload.line as number));
          if (idx >= 0) setStepIdx(idx);
        } else if (action === "step_forward") {
          setStepIdx((i) => Math.min(steps.length - 1, i + 1));
        } else if (action === "step_back") {
          setStepIdx((i) => Math.max(0, i - 1));
        }
      },
      getSnapshot: buildSnapshot,
      checkCondition(expectedCondition: string) {
        return evaluatePythonCondition(currentStep, expectedCondition);
      },
    }),
    [buildSnapshot, code, currentStep, predictionAnswered, runTrace, steps],
  );

  const lines = code.split("\n");

  const jumpToLine = (lineNum: number) => {
    const idx = steps.findIndex((s) => s.lineNumber === lineNum);
    if (idx >= 0) {
      setStepIdx(idx);
      setLastAction(`clicked_line_${lineNum}`);
    }
  };

  return (
    <div className="flex flex-col gap-4 w-full">
      {/* Predict Before Running Gate */}
      {predictionCheck ? (
        <div className="border border-violet-200 rounded-xl bg-violet-50/70 p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-semibold text-violet-950">
              Predict Before Running
            </div>
            {predictionAnswer !== null ? (
              <span
                className={`text-xs font-semibold ${
                  predictionAnswer === predictionCheck.correctIndex
                    ? "text-emerald-700"
                    : "text-amber-800"
                }`}
              >
                {predictionAnswer === predictionCheck.correctIndex
                  ? "Prediction confirmed - trace unlocked"
                  : "Prediction recorded - inspect the trace to see why"}
              </span>
            ) : (
              <span className="text-[11px] text-violet-700">
                Pick an answer to unlock Run &amp; Trace and stepping
              </span>
            )}
          </div>
          <p className="text-sm text-slate-800">{predictionCheck.question}</p>
          <div className="flex flex-wrap gap-2">
            {predictionCheck.options.map((option, idx) => {
              const answered = predictionAnswer !== null;
              const isPicked = predictionAnswer === idx;
              const isCorrect = idx === predictionCheck.correctIndex;
              return (
                <button
                  key={option}
                  type="button"
                  disabled={answered}
                  onClick={() => answerPrediction(idx)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors text-left ${
                    answered && isCorrect
                      ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                      : answered && isPicked
                        ? "border-amber-300 bg-amber-50 text-amber-900"
                        : "border-violet-200 bg-white text-slate-800 hover:border-violet-400 disabled:opacity-70"
                  }`}
                >
                  {option}
                </button>
              );
            })}
          </div>
          {predictionAnswer !== null && predictionCheck.explanation ? (
            <p className="text-xs text-violet-900/80">{predictionCheck.explanation}</p>
          ) : null}
        </div>
      ) : null}
      {/* Code Editor + Line Stepper */}
      <div className="border border-slate-200 rounded-xl bg-white overflow-hidden shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-slate-100 bg-slate-50/70">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-700">Python Sandbox</span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              Step {steps.length > 0 ? stepIdx + 1 : 0} / {steps.length}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setStepIdx((i) => Math.max(0, i - 1));
                setLastAction("step_back");
              }}
              disabled={!predictionAnswered || stepIdx <= 0}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 bg-white hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
            >
              <SkipBack className="w-3.5 h-3.5" />
              Back
            </button>
            <button
              type="button"
              onClick={() => {
                setStepIdx((i) => Math.min(steps.length - 1, i + 1));
                setLastAction("step_forward");
              }}
              disabled={!predictionAnswered || stepIdx >= steps.length - 1}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 bg-white hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
            >
              Forward
              <SkipForward className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setLastAction("run_trace");
                void runTrace(code);
              }}
              disabled={!predictionAnswered || isRunning}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" />
              {isRunning ? "Tracing..." : "Run & Trace"}
            </button>
            <button
              type="button"
              onClick={() => {
                setCode(initialCode);
                setPredictionAnswer(null);
                setLastAction("reset_code");
                if (!predictionRequired) void runTrace(initialCode, 1);
              }}
              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50"
              title="Reset starter snippet"
              aria-label="Reset starter snippet"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Quick Experiment Presets */}
        <div className="px-4 py-2 border-b border-slate-100 bg-slate-50/40 flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-medium text-slate-500">Try variation:</span>
          {(topic.id === "py.vars.aliasing"
            ? [
                { label: "Alias (b = a)", code: `a = [1, 2]\nb = a\nb.append(3)\nprint(a)` },
                { label: "Break Alias (.copy)", code: `a = [1, 2]\nb = a.copy()\nb.append(3)\nprint(a, b)` },
                { label: "Index Mutate (b[0])", code: `a = [10, 20]\nb = a\nb[0] = 99\nprint(a)` },
              ]
            : topic.id === "py.lists.slicing"
              ? [
                  { label: "Slice Copy (a[:])", code: `a = [1, 2, 3]\nb = a[:]\nb[0] = 99\nprint(a, b)` },
                  { label: "Sub-Slice (a[1:])", code: `a = [10, 20, 30]\nb = a[1:]\nprint(b)` },
                ]
              : topic.id === "py.control.if_filter"
                ? [
                    { label: "Filter >= 5", code: `kept = []\nfor n in [2, 7, 4, 9]:\n    if n >= 5:\n        kept.append(n)\nprint(kept)` },
                    { label: "Even Numbers", code: `evens = []\nfor n in range(6):\n    if n % 2 == 0:\n        evens.append(n)\nprint(evens)` },
                  ]
                : topic.id === "py.loops.for_trace"
                  ? [
                      { label: "List [2, 4, 6]", code: `total = 0\nfor n in [2, 4, 6]:\n    total = total + n\nprint(total)` },
                      { label: "range(4) += n", code: `total = 0\nfor n in range(4):\n    total += n\nprint(total)` },
                    ]
                  : [
                      { label: "Int Rebind", code: `score = 10\nbonus = score\nscore = score + 5\nprint(score, bonus)` },
                      { label: "Chain += 3", code: `x = 4\ny = x\nx += 3\nprint(x, y)` },
                    ]
          ).map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => {
                setCode(preset.code);
                setLastAction(`preset:${preset.label}`);
                if (predictionRequired && predictionAnswer === null) return;
                void runTrace(preset.code, 1);
              }}
              className="px-2.5 py-1 text-[11px] font-medium rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 whitespace-nowrap"
            >
              {preset.label}
            </button>
          ))}
        </div>

        {/* Clickable line indicator + editable code area */}
        <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-100">
          <div className="p-3 bg-slate-50/50">
            <div className="text-[11px] font-medium text-slate-500 mb-1.5">
              Execution Trace (click a line to inspect)
            </div>
            <div className="space-y-0.5 font-mono text-xs">
              {lines.map((lineText, idx) => {
                const lineNum = idx + 1;
                const isActive = currentStep?.lineNumber === lineNum;
                const isReachable = steps.some((s) => s.lineNumber === lineNum);
                return (
                  <div key={lineNum} className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => jumpToLine(lineNum)}
                      disabled={!isReachable}
                      className={`flex-1 min-w-0 flex items-center gap-2.5 px-2 py-1 rounded text-left transition-colors ${
                        isActive
                          ? "bg-sky-100 text-sky-950 font-semibold"
                          : isReachable
                            ? "hover:bg-slate-100 text-slate-700"
                            : "text-slate-400 cursor-default"
                      }`}
                    >
                      <span className="w-5 text-right text-slate-400 tabular-nums shrink-0">
                        {lineNum}
                      </span>
                      <span className="truncate">{lineText || " "}</span>
                    </button>
                    {isActive && onAskWhyLine && currentStep ? (
                      <button
                        type="button"
                        title={`Why does line ${lineNum} execute here?`}
                        aria-label={`Why does line ${lineNum} execute here?`}
                        onClick={() => {
                          const localsSummary =
                            Object.entries(currentStep.locals)
                              .map(([k, id]) => `${k}=${currentStep.heap[id]?.repr ?? id}`)
                              .join(", ") || "empty";
                          const heapSummary =
                            Object.values(currentStep.heap)
                              .map((obj) => `${obj.id}:${obj.repr}`)
                              .join("; ") || "empty";
                          onAskWhyLine(
                            `Why does line ${lineNum} (${lineText.trim() || "(blank)"}) execute here? My current locals are [${localsSummary}], heap is [${heapSummary}], and stdout is "${currentStep.stdout.trim()}".`,
                          );
                        }}
                        className="shrink-0 w-5 h-5 rounded-full border border-sky-300 bg-white text-sky-700 text-[11px] font-bold hover:bg-sky-50"
                      >
                        ?
                      </button>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="p-3 flex flex-col">
            <label htmlFor="python-editor" className="text-[11px] font-medium text-slate-500 mb-1.5">
              Editable Python Code
            </label>
            <textarea
              id="python-editor"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              spellCheck={false}
              rows={Math.max(5, lines.length)}
              className="w-full flex-1 font-mono text-xs leading-relaxed text-slate-900 bg-white border border-slate-200 rounded-lg p-2.5 focus:outline-none focus:ring-2 focus:ring-sky-500 resize-y"
            />
          </div>
        </div>

        {/* Step scrubber */}
        {steps.length > 1 ? (
          <div className="px-4 py-2 border-t border-slate-100 bg-slate-50/60 flex items-center gap-3">
            <label htmlFor="trace-scrubber" className="text-xs font-medium text-slate-600 whitespace-nowrap">
              Timeline Scrubber
            </label>
            <input
              id="trace-scrubber"
              type="range"
              min={0}
              max={steps.length - 1}
              value={stepIdx}
              onChange={(e) => {
                setStepIdx(Number(e.target.value));
                setLastAction("scrub_step");
              }}
              className="flex-1 accent-sky-600"
            />
            <span className="text-xs font-mono text-slate-600 tabular-nums whitespace-nowrap">
              Line {currentStep?.lineNumber ?? "-"}
            </span>
          </div>
        ) : null}

        {error ? (
          <div className="px-4 py-2.5 border-t border-red-200 bg-red-50 flex items-center gap-2 text-xs text-red-800">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}
      </div>

      {/* Live Stack + Heap Memory Diagram */}
      <MemoryDiagram step={currentStep} />

      {/* Stdout & Local Quick Checks */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="border border-slate-200 rounded-xl bg-slate-900 text-slate-100 p-3.5">
          <div className="text-xs font-medium text-slate-400 mb-1.5">Console Output</div>
          <pre className="font-mono text-xs whitespace-pre-wrap min-h-[28px] text-emerald-300">
            {currentStep?.stdout?.trim() ? currentStep.stdout : "(no output yet at this step)"}
          </pre>
        </div>

        {topic.quickChecks && topic.quickChecks.length > 0 ? (
          <div className="border border-slate-200 rounded-xl bg-white p-3.5 space-y-2">
            <div className="text-xs font-semibold text-slate-700">Self-Check Milestones</div>
            {topic.quickChecks.map((qc) => {
              const passed = evaluatePythonCondition(currentStep, qc.expectedCondition);
              return (
                <div
                  key={qc.id}
                  className={`flex items-start gap-2 text-xs rounded-lg p-2 border ${
                    passed
                      ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                      : "border-slate-200 bg-slate-50 text-slate-700"
                  }`}
                >
                  <CheckCircle2
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      passed ? "text-emerald-600" : "text-slate-300"
                    }`}
                  />
                  <div>
                    <span className="font-medium">{qc.prompt}</span>
                    {passed ? (
                      <span className="ml-1.5 font-semibold text-emerald-700">Passed</span>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        ) : null}
      </div>
    </div>
  );
}
