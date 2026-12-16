import { useCallback, useEffect, useImperativeHandle, useState, type Ref } from "react";
import { Play, RotateCcw, SkipForward } from "lucide-react";
import type { Topic } from "../../curriculum/schema.ts";
import type { LabController, LabStateSnapshot } from "../registry.ts";
import {
  ALGORITHM_IDS,
  BFS_GRAPH,
  COMPLEXITY_DISPLAY,
  applyAlgorithmStep,
  createInitialAlgorithmsState,
  describeAlgorithmsState,
  evaluateAlgorithmsCondition,
  runAlgorithmToCompletion,
  runBfs,
  runBinarySearch,
  runBubbleSort,
  type AlgorithmId,
  type AlgorithmsLabState,
} from "./algorithms-logic.ts";

interface Props {
  topic: Topic;
  ref?: Ref<LabController>;
  onStateChange?: (snapshot: LabStateSnapshot) => void;
  predictionUnlocked?: boolean;
}

const ALGORITHM_LABELS: Record<AlgorithmId, string> = {
  binary_search: "Binary search",
  bubble_sort: "Bubble sort",
  bfs: "Breadth-first search",
};

export function AlgorithmsLab({ topic, ref, onStateChange, predictionUnlocked = true }: Props) {
  const cfg = topic.initialLabConfig ?? {};
  const [state, setState] = useState<AlgorithmsLabState>(() => createInitialAlgorithmsState(cfg));
  const [lastAction, setLastAction] = useState("loaded_topic");

  useEffect(() => {
    setState(createInitialAlgorithmsState(topic.initialLabConfig ?? {}));
    setLastAction("loaded_topic");
  }, [topic.id, topic.initialLabConfig]);

  const buildSnapshot = useCallback((): LabStateSnapshot => {
    const summaryText = describeAlgorithmsState(state);
    const visitedNodes = state.algorithm === "bfs" ? [...state.visited] : [];
    return {
      labId: "algorithms",
      summaryText,
      structuredState: {
        ...state,
        visitedNodes,
      },
      lastUserAction: lastAction,
      error: null,
    };
  }, [lastAction, state]);

  useEffect(() => {
    onStateChange?.(buildSnapshot());
  }, [buildSnapshot, onStateChange]);

  useImperativeHandle(
    ref,
    () => ({
      executeCommand(action: string, payload: Record<string, unknown>) {
        setLastAction(`labCommand:${action}`);
        setState((prev) => {
          if (action === "restore_snapshot") {
            const snap = payload.snapshot && typeof payload.snapshot === "object"
              ? (payload.snapshot as { structuredState?: Record<string, unknown> })
              : null;
            const restored = (snap?.structuredState ?? payload) as Record<string, unknown>;
            return createInitialAlgorithmsState({ ...prev, ...restored });
          }
          if (action === "set_algorithm" && typeof payload.algorithm === "string" && (ALGORITHM_IDS as readonly string[]).includes(payload.algorithm)) {
            return createInitialAlgorithmsState({
              algorithm: payload.algorithm,
              array: payload.array,
              target: payload.target,
              start: payload.start,
            });
          }
          if (action === "set_array" && Array.isArray(payload.array)) {
            return createInitialAlgorithmsState({ ...prev, array: payload.array });
          }
          if (action === "set_target") {
            return createInitialAlgorithmsState({ ...prev, target: payload.target });
          }
          if (action === "set_start" && typeof payload.start === "string") {
            return createInitialAlgorithmsState({ ...prev, start: payload.start });
          }
          if (action === "step") return applyAlgorithmStep(prev);
          if (action === "run_to_completion") return runAlgorithmToCompletion(prev);
          if (action === "reset_trace") {
            return createInitialAlgorithmsState({
              algorithm: prev.algorithm,
              array: prev.array,
              target: prev.target,
              start: prev.start,
            });
          }
          return prev;
        });
      },
      getSnapshot: buildSnapshot,
      checkCondition(expectedCondition: string) {
        const evalState = {
          ...state,
          found: state.found,
          complexity: COMPLEXITY_DISPLAY[state.algorithm],
        };
        return evaluateAlgorithmsCondition(evalState, expectedCondition);
      },
    }),
    [buildSnapshot, state],
  );

  const visitedNodes = state.algorithm === "bfs" ? state.visited : [];
  const binaryDigest = state.algorithm === "binary_search"
    ? runBinarySearch(state.array, typeof state.target === "number" ? state.target : 0)
    : null;
  const bubbleDigest = state.algorithm === "bubble_sort" ? runBubbleSort(state.array) : null;

  return (
    <div className="flex flex-col gap-4 w-full">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-xs text-slate-700 space-y-1">
          <span className="block font-semibold">Algorithm</span>
          <select
            aria-label="Algorithm"
            value={state.algorithm}
            disabled={!predictionUnlocked}
            onChange={(event) => {
              setState(createInitialAlgorithmsState({ algorithm: event.target.value as AlgorithmId }));
              setLastAction("set_algorithm");
            }}
            className="min-h-9 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-800 disabled:opacity-60"
          >
            {ALGORITHM_IDS.map((id) => (
              <option key={id} value={id}>
                {ALGORITHM_LABELS[id]}
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              if (!predictionUnlocked) return;
              setState(applyAlgorithmStep(state));
              setLastAction("step");
            }}
            disabled={!predictionUnlocked || state.found}
            className="inline-flex items-center gap-1 min-h-9 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
          >
            <SkipForward className="w-3.5 h-3.5" aria-hidden="true" />
            Step
          </button>
          <button
            type="button"
            onClick={() => {
              if (!predictionUnlocked) return;
              setState(runAlgorithmToCompletion(state));
              setLastAction("run_to_completion");
            }}
            disabled={!predictionUnlocked || state.found}
            className="inline-flex items-center gap-1 min-h-9 px-3 py-1.5 text-xs font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
          >
            <Play className="w-3.5 h-3.5" aria-hidden="true" />
            Run
          </button>
          <button
            type="button"
            onClick={() => {
              if (!predictionUnlocked) return;
              setState(createInitialAlgorithmsState({
                algorithm: state.algorithm,
                array: state.array,
                target: state.target,
                start: state.start,
              }));
              setLastAction("reset_trace");
            }}
            disabled={!predictionUnlocked}
            className="inline-flex items-center gap-1 min-h-9 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Reset trace
          </button>
        </div>
      </div>

      <div role="status" aria-live="polite" className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
        {describeAlgorithmsState(state)}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] gap-4">
        <div className="space-y-3">
          <section className="border border-slate-200 rounded-xl bg-white p-3 space-y-2">
            <h3 className="text-sm font-semibold text-slate-800">Input</h3>
            {state.algorithm === "bfs" ? (
              <>
                <label className="block text-xs text-slate-700 space-y-1">
                  <span className="block font-semibold">Start node</span>
                  <select
                    aria-label="Start node"
                    value={state.start}
                    disabled={!predictionUnlocked}
                    onChange={(event) => {
                      setState(createInitialAlgorithmsState({ ...state, start: event.target.value }));
                      setLastAction("set_start");
                    }}
                    className="w-full min-h-9 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"
                  >
                    {Object.keys(BFS_GRAPH).map((node) => (
                      <option key={node} value={node}>{node}</option>
                    ))}
                  </select>
                </label>
                <label className="block text-xs text-slate-700 space-y-1">
                  <span className="block font-semibold">Target node</span>
                  <select
                    aria-label="Target node"
                    value={String(state.target)}
                    disabled={!predictionUnlocked}
                    onChange={(event) => {
                      setState(createInitialAlgorithmsState({ ...state, target: event.target.value }));
                      setLastAction("set_target");
                    }}
                    className="w-full min-h-9 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"
                  >
                    {Object.keys(BFS_GRAPH).map((node) => (
                      <option key={node} value={node}>{node}</option>
                    ))}
                  </select>
                </label>
              </>
            ) : (
              <>
                <label className="block text-xs text-slate-700 space-y-1">
                  <span className="block font-semibold">Array (comma-separated)</span>
                  <input
                    type="text"
                    aria-label="Array"
                    value={state.array.join(", ")}
                    disabled={!predictionUnlocked}
                    onChange={(event) => {
                      const parsed = event.target.value
                        .split(",")
                        .map((part) => Number(part.trim()))
                        .filter((value) => Number.isFinite(value));
                      setState(createInitialAlgorithmsState({ ...state, array: parsed, target: state.target }));
                      setLastAction("set_array");
                    }}
                    className="w-full min-h-9 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-mono"
                  />
                </label>
                {state.algorithm === "binary_search" ? (
                  <label className="block text-xs text-slate-700 space-y-1">
                    <span className="block font-semibold">Target value</span>
                    <input
                      type="number"
                      aria-label="Target value"
                      value={state.target}
                      disabled={!predictionUnlocked}
                      onChange={(event) => {
                        setState(createInitialAlgorithmsState({ ...state, target: Number(event.target.value) }));
                        setLastAction("set_target");
                      }}
                      className="w-full min-h-9 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-mono"
                    />
                  </label>
                ) : null}
              </>
            )}
          </section>

          <section className="border border-slate-200 rounded-xl bg-white p-3 space-y-2">
            <h3 className="text-sm font-semibold text-slate-800">Counters</h3>
            <dl className="grid grid-cols-2 gap-2 text-xs">
              <div><dt className="text-slate-500">Steps</dt><dd className="font-mono font-semibold text-slate-800">{state.steps}</dd></div>
              <div><dt className="text-slate-500">Comparisons</dt><dd className="font-mono font-semibold text-slate-800">{state.comparisons}</dd></div>
              <div><dt className="text-slate-500">Swaps</dt><dd className="font-mono font-semibold text-slate-800">{state.swaps}</dd></div>
              <div><dt className="text-slate-500">Visited</dt><dd className="font-mono font-semibold text-slate-800">{state.algorithm === "bfs" ? state.visited.length : "—"}</dd></div>
              <div><dt className="text-slate-500">Found / sorted</dt><dd className="font-mono font-semibold text-slate-800">{state.found ? "yes" : "no"}</dd></div>
              <div><dt className="text-slate-500">Complexity</dt><dd className="font-mono font-semibold text-slate-800">{COMPLEXITY_DISPLAY[state.algorithm]}</dd></div>
            </dl>
          </section>
        </div>

        <section className="border border-slate-200 rounded-xl bg-white p-3 space-y-3">
          <h3 className="text-sm font-semibold text-slate-800">
            {state.algorithm === "bfs" ? "Graph traversal" : "Array state"}
          </h3>
          {state.algorithm === "bfs" ? (
            <div className="space-y-2 text-xs">
              <p className="text-slate-600">Graph (fixed, deterministic alphabetical order): A→B,C; B→A,D; C→A,D; D→B,C,E; E→D.</p>
              <p className="font-mono text-slate-800">
                Visited: {visitedNodes.length > 0 ? visitedNodes.join(" → ") : "(none yet)"}
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-1.5" aria-label="Array cells">
                {state.array.map((value, index) => (
                  <span
                    key={`${index}-${value}`}
                    className="inline-flex min-w-9 min-h-9 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 px-2 font-mono text-xs text-slate-800"
                  >
                    {value}
                  </span>
                ))}
              </div>
              {binaryDigest ? (
                <p className="text-[11px] text-slate-500">
                  Full trace: {binaryDigest.found ? "found" : "not found"} in {binaryDigest.comparisons} comparison(s).
                </p>
              ) : null}
              {bubbleDigest ? (
                <p className="text-[11px] text-slate-500">
                  Sorted target: [{bubbleDigest.array.join(", ")}]; {bubbleDigest.swaps} swap(s), {bubbleDigest.comparisons} comparison(s).
                </p>
              ) : null}
            </div>
          )}
        </section>
      </div>

      <section className="border border-slate-200 rounded-xl bg-white p-3">
        <table className="w-full text-xs text-left">
          <caption className="text-left text-[11px] font-semibold text-slate-700 mb-1.5">
            Trace summary
          </caption>
          <thead>
            <tr className="text-[10px] uppercase tracking-wide text-slate-500">
              <th scope="col" className="py-1 pr-2 font-semibold">Metric</th>
              <th scope="col" className="py-1 pr-2 font-semibold">Value</th>
              <th scope="col" className="py-1 font-semibold">Note</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            <tr><th scope="row" className="py-1 pr-2 font-medium text-slate-700">Algorithm</th><td className="py-1 pr-2 font-mono">{ALGORITHM_LABELS[state.algorithm]}</td><td className="py-1 text-slate-600">Fixed input; no timing or randomness</td></tr>
            <tr><th scope="row" className="py-1 pr-2 font-medium text-slate-700">Steps</th><td className="py-1 pr-2 font-mono">{state.steps}</td><td className="py-1 text-slate-600">Each Step advances one probe or pass</td></tr>
            <tr><th scope="row" className="py-1 pr-2 font-medium text-slate-700">Comparisons</th><td className="py-1 pr-2 font-mono">{state.comparisons}</td><td className="py-1 text-slate-600">Key comparisons performed</td></tr>
            <tr><th scope="row" className="py-1 pr-2 font-medium text-slate-700">Swaps</th><td className="py-1 pr-2 font-mono">{state.swaps}</td><td className="py-1 text-slate-600">Adjacent swaps (bubble sort)</td></tr>
            <tr><th scope="row" className="py-1 pr-2 font-medium text-slate-700">Complexity</th><td className="py-1 pr-2 font-mono">{COMPLEXITY_DISPLAY[state.algorithm]}</td><td className="py-1 text-slate-600">Worst-case growth class</td></tr>
          </tbody>
        </table>
      </section>

      <p className="text-[11px] text-slate-500 leading-relaxed">
        Scope note: deterministic traces over fixed fixtures (binary search on a sorted 10-element array, bubble sort on 5 elements,
        BFS on a 5-node graph). Complexity labels are worst-case growth classes; BFS finds shortest paths in unweighted graphs only.
      </p>
    </div>
  );
}
