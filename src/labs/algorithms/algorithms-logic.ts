import { evaluateConditionExpression } from "../condition-expression.ts";

export type AlgorithmId = "binary_search" | "bubble_sort" | "bfs";

export interface AlgorithmsLabState {
  algorithm: AlgorithmId;
  array: number[];
  /** Numeric target for binary search; node label ("E") for BFS. */
  target: number | string;
  start: string;
  steps: number;
  comparisons: number;
  swaps: number;
  /** BFS visited node labels in discovery order (numeric indices are derived on demand). */
  visited: string[];
  found: boolean;
  complexity: string;
}

export interface BinarySearchStep {
  done: boolean;
  low: number;
  high: number;
  mid: number;
  value: number;
  comparison: boolean;
  found: boolean;
  comparisons: number;
  steps: number;
}

export interface BubbleSortStep {
  done: boolean;
  array: number[];
  comparisons: number;
  swaps: number;
  steps: number;
}

export interface BfsStep {
  done: boolean;
  visited: string[];
  queue: string[];
  found: boolean;
  steps: number;
}

/** Fixed fixtures; no randomness and no timing. */
export const BINARY_SEARCH_ARRAY = [2, 5, 8, 12, 16, 23, 38, 56, 72, 91] as const; // target 23
export const BUBBLE_SORT_ARRAY = [5, 1, 4, 2, 8] as const; // 4 swaps to sort
export const BFS_GRAPH = {
  A: ["B", "C"],
  B: ["A", "D"],
  C: ["A", "D"],
  D: ["B", "C", "E"],
  E: ["D"],
} as const; // start A, target E

export const ALGORITHM_IDS: readonly AlgorithmId[] = ["binary_search", "bubble_sort", "bfs"];
export const MAX_ARRAY_LENGTH = 32;
export const COMPLEXITY_DISPLAY: Record<AlgorithmId, string> = {
  binary_search: "O(log n)",
  bubble_sort: "O(n²)",
  bfs: "O(V+E)",
};
export const COMPLEXITY_TOKENS: Record<string, AlgorithmId> = {
  log_n: "binary_search",
  n_squared: "bubble_sort",
  v_plus_e: "bfs",
};
export const BFS_NODE_IDS = Object.keys(BFS_GRAPH);

function clampArray(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is number => typeof item === "number" && Number.isFinite(item))
    .map((item) => Math.trunc(item))
    .slice(0, MAX_ARRAY_LENGTH);
}

function normalizeAlgorithm(raw: unknown): AlgorithmId {
  return typeof raw === "string" && (ALGORITHM_IDS as readonly string[]).includes(raw)
    ? (raw as AlgorithmId)
    : "binary_search";
}

export function createInitialAlgorithmsState(cfg: Record<string, unknown>): AlgorithmsLabState {
  const algorithm = normalizeAlgorithm(cfg.algorithm);
  const defaultArray =
    algorithm === "bubble_sort"
      ? [...BUBBLE_SORT_ARRAY]
      : algorithm === "binary_search"
        ? [...BINARY_SEARCH_ARRAY]
        : [];
  const array = Array.isArray(cfg.array) ? clampArray(cfg.array) : defaultArray;
  const defaultTarget = algorithm === "binary_search" ? 23 : algorithm === "bubble_sort" ? 0 : 0;
  const rawTarget = typeof cfg.target === "number" && Number.isFinite(cfg.target)
    ? Math.trunc(cfg.target)
    : typeof cfg.target === "string" && cfg.target.trim() !== "" && Number.isFinite(Number(cfg.target))
      ? Math.trunc(Number(cfg.target))
      : null;
  const target = algorithm === "bfs"
    ? typeof cfg.target === "string" && cfg.target.trim() !== ""
      ? cfg.target.trim().toUpperCase()
      : "E"
    : rawTarget ?? defaultTarget;
  const start = algorithm === "bfs"
    ? typeof cfg.start === "string" && cfg.start.trim() !== ""
      ? cfg.start.trim().toUpperCase()
      : "A"
    : "A";
  const visited = Array.isArray(cfg.visited)
    ? cfg.visited
        .filter((item): item is string => typeof item === "string" && item.trim() !== "")
        .map((item) => item.trim().toUpperCase())
    : [];
  const normalizedTarget = algorithm === "bfs"
    ? String(target)
    : typeof target === "number"
      ? target
      : defaultTarget;
  return {
    algorithm,
    array,
    target: normalizedTarget,
    start,
    steps: typeof cfg.steps === "number" && Number.isFinite(cfg.steps) ? Math.max(0, Math.trunc(cfg.steps)) : 0,
    comparisons: typeof cfg.comparisons === "number" && Number.isFinite(cfg.comparisons) ? Math.max(0, Math.trunc(cfg.comparisons)) : 0,
    swaps: typeof cfg.swaps === "number" && Number.isFinite(cfg.swaps) ? Math.max(0, Math.trunc(cfg.swaps)) : 0,
    visited,
    found: cfg.found === true,
    complexity: COMPLEXITY_DISPLAY[algorithm],
  };
}

/** Binary search over a sorted array; rejects unsorted arrays by reporting a deterministic error flag via state. */
export function binarySearchIsSorted(array: readonly number[]): boolean {
  for (let i = 1; i < array.length; i += 1) {
    if (array[i] < array[i - 1]) return false;
  }
  return true;
}

/**
 * Performs one binary-search probe on the remaining range. State does not
 * carry low/high, so the deterministic trace is derived from the current
 * counters: `steps` probes have already happened, and each probe halves the
 * candidate range. Returns the next probe or a done marker.
 */
export function stepBinarySearch(
  array: readonly number[],
  target: number,
  previousComparisons: number,
): BinarySearchStep {
  if (!binarySearchIsSorted(array)) {
    return { done: true, low: 0, high: -1, mid: -1, value: NaN, comparison: false, found: false, comparisons: previousComparisons, steps: previousComparisons };
  }
  // Reconstruct the probe index from prior comparison count deterministically.
  let low = 0;
  let high = array.length - 1;
  let probe = 0;
  while (probe < previousComparisons && low <= high) {
    const mid = Math.floor((low + high) / 2);
    if (array[mid] === target) break;
    if (array[mid] < target) low = mid + 1;
    else high = mid - 1;
    probe += 1;
  }
  if (low > high) {
    return { done: true, low, high, mid: -1, value: NaN, comparison: false, found: false, comparisons: previousComparisons, steps: previousComparisons };
  }
  const mid = Math.floor((low + high) / 2);
  const value = array[mid];
  const found = value === target;
  const done = found || low === high;
  return {
    done,
    low,
    high,
    mid,
    value,
    comparison: true,
    found,
    comparisons: previousComparisons + 1,
    steps: previousComparisons + 1,
  };
}

/** Runs binary search to completion, returning the final found flag and comparison count. */
export function runBinarySearch(array: readonly number[], target: number): { found: boolean; comparisons: number; steps: number } {
  if (!binarySearchIsSorted(array) || array.length === 0) return { found: false, comparisons: 0, steps: 0 };
  let low = 0;
  let high = array.length - 1;
  let comparisons = 0;
  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    comparisons += 1;
    if (array[mid] === target) return { found: true, comparisons, steps: comparisons };
    if (array[mid] < target) low = mid + 1;
    else high = mid - 1;
  }
  return { found: false, comparisons, steps: comparisons };
}

/** One adjacent pass of bubble sort from the current array copy. */
export function stepBubbleSort(array: readonly number[], _previousSwaps = 0): BubbleSortStep {
  const next = [...array];
  let comparisons = 0;
  let swaps = 0;
  // Deterministic single pass: compare adjacent pairs left to right. The
  // caller passes the array returned by the previous step to progress.
  for (let i = 0; i < next.length - 1; i += 1) {
    comparisons += 1;
    if (next[i] > next[i + 1]) {
      const tmp = next[i];
      next[i] = next[i + 1];
      next[i + 1] = tmp;
      swaps += 1;
    }
  }
  return { done: next.every((value, idx) => idx === 0 || next[idx - 1] <= value), array: next, comparisons, swaps, steps: 1 };
}

/** Full deterministic bubble sort trace returning final array and counters. */
export function runBubbleSort(array: readonly number[]): { array: number[]; comparisons: number; swaps: number; sorted: boolean } {
  const next = [...array];
  let comparisons = 0;
  let swaps = 0;
  for (let pass = 0; pass < next.length; pass += 1) {
    let swapped = false;
    for (let i = 0; i < next.length - 1 - pass; i += 1) {
      comparisons += 1;
      if (next[i] > next[i + 1]) {
        const tmp = next[i];
        next[i] = next[i + 1];
        next[i + 1] = tmp;
        swaps += 1;
        swapped = true;
      }
    }
    if (!swapped) break;
  }
  const sorted = next.every((value, idx) => idx === 0 || next[idx - 1] <= value);
  return { array: next, comparisons, swaps, sorted };
}

/** Explores BFS from `start` until `target` is dequeued (discovery order includes every node enqueued). */
export function runBfs(start: string, target: string): { visited: string[]; found: boolean; visitedCount: number } {
  const graph: Record<string, readonly string[]> = BFS_GRAPH;
  const startId = start.trim().toUpperCase();
  const targetId = target.trim().toUpperCase();
  if (!(startId in graph)) return { visited: [], found: false, visitedCount: 0 };
  const queue: string[] = [startId];
  const visited: string[] = [];
  const enqueued = new Set<string>([startId]);
  while (queue.length > 0) {
    const node = queue.shift() as string;
    visited.push(node);
    if (node === targetId) return { visited, found: true, visitedCount: visited.length };
    const neighbours = [...(graph[node] ?? [])].sort();
    for (const neighbour of neighbours) {
      if (!enqueued.has(neighbour)) {
        enqueued.add(neighbour);
        queue.push(neighbour);
      }
    }
  }
  return { visited, found: false, visitedCount: visited.length };
}

/** Next deterministic BFS step given how many nodes have been visited so far. */
export function stepBfs(start: string, target: string, visitedCount: number): BfsStep {
  const full = runBfs(start, target);
  const nextCount = Math.min(full.visited.length, visitedCount + 1);
  const visited = full.visited.slice(0, nextCount);
  return {
    done: nextCount >= full.visited.length,
    visited,
    queue: full.visited.slice(nextCount),
    found: full.found && nextCount >= full.visited.length,
    steps: nextCount,
  };
}

/** Normalizes the state after a step/run command so counters and flags are consistent. */
export function applyAlgorithmStep(state: AlgorithmsLabState): AlgorithmsLabState {
  if (state.algorithm === "binary_search") {
    if (state.found) return state;
    const target = typeof state.target === "number" ? state.target : 0;
    const step = stepBinarySearch(state.array, target, state.comparisons);
    if (step.done && !step.found && step.comparison) {
      return { ...state, comparisons: step.comparisons, steps: step.steps, found: false };
    }
    return { ...state, comparisons: step.comparisons, steps: step.steps, found: step.found };
  }
  if (state.algorithm === "bubble_sort") {
    if (state.steps >= Math.max(1, state.array.length * state.array.length)) return state;
    const result = stepBubbleSort(state.array, state.swaps);
    return {
      ...state,
      array: result.array,
      comparisons: state.comparisons + result.comparisons,
      swaps: state.swaps + result.swaps,
      steps: state.steps + 1,
      found: result.done,
    };
  }
  const step = stepBfs(state.start, String(state.target), state.visited.length);
  return {
    ...state,
    visited: step.visited,
    steps: Math.max(state.steps, step.steps),
    found: step.found,
  };
}

/** Runs the current algorithm to completion deterministically. */
export function runAlgorithmToCompletion(state: AlgorithmsLabState): AlgorithmsLabState {
  if (state.algorithm === "binary_search") {
    const target = typeof state.target === "number" ? state.target : 0;
    const result = runBinarySearch(state.array, target);
    return { ...state, comparisons: result.comparisons, steps: result.steps, found: result.found, complexity: COMPLEXITY_DISPLAY.binary_search };
  }
  if (state.algorithm === "bubble_sort") {
    const result = runBubbleSort(state.array);
    return {
      ...state,
      array: result.array,
      comparisons: result.comparisons,
      swaps: result.swaps,
      steps: state.steps + state.array.length,
      found: result.sorted,
      complexity: COMPLEXITY_DISPLAY.bubble_sort,
    };
  }
  const result = runBfs(state.start, String(state.target));
  return {
    ...state,
    visited: result.visited,
    steps: result.visitedCount,
    found: result.found,
    complexity: COMPLEXITY_DISPLAY.bfs,
  };
}

export function complexityTokenFor(algorithm: AlgorithmId): string {
  if (algorithm === "binary_search") return "log_n";
  if (algorithm === "bubble_sort") return "n_squared";
  return "v_plus_e";
}

/** Deterministic boolean conditions currently supported by the algorithms manifest. */
export function evaluateAlgorithmsCondition(state: AlgorithmsLabState, expectedCondition: string): boolean {
  return evaluateConditionExpression(expectedCondition, (atom) => {
    const trimmed = atom.trim();
    if (!trimmed) return false;
    const colon = trimmed.indexOf(":");
    const kind = colon >= 0 ? trimmed.slice(0, colon).trim() : trimmed;
    const rawArg = colon >= 0 ? trimmed.slice(colon + 1).trim() : "";
    switch (kind) {
      case "algorithm_is":
        return state.algorithm === rawArg;
      case "target_found":
        return state.found;
      case "comparisons_lte": {
        const limit = Number(rawArg);
        return Number.isFinite(limit) && state.comparisons <= limit;
      }
      case "swaps_lte": {
        const limit = Number(rawArg);
        return Number.isFinite(limit) && state.swaps <= limit;
      }
      case "array_sorted": {
        if (state.algorithm !== "bubble_sort") return false;
        return state.array.every((value, index) => index === 0 || state.array[index - 1] <= value);
      }
      case "visited_count_lte": {
        if (state.algorithm !== "bfs") return false;
        const limit = Number(rawArg);
        return Number.isFinite(limit) && state.found && state.visited.length <= limit;
      }
      case "complexity_is": {
        const expectedAlgorithm = COMPLEXITY_TOKENS[rawArg];
        return expectedAlgorithm !== undefined && state.complexity === COMPLEXITY_DISPLAY[expectedAlgorithm];
      }
      case "steps_gte": {
        const min = Number(rawArg);
        return Number.isFinite(min) && state.steps >= min;
      }
      default:
        return false;
    }
  });
}

export function describeAlgorithmsState(state: AlgorithmsLabState): string {
  if (state.algorithm === "binary_search") {
    return `Binary search on sorted array [${state.array.join(", ")}] for target ${state.target}: ${state.comparisons} comparison(s), ${state.steps} step(s), found=${state.found}. Complexity ${state.complexity}.`;
  }
  if (state.algorithm === "bubble_sort") {
    return `Bubble sort on [${state.array.join(", ")}]: ${state.comparisons} comparison(s), ${state.swaps} swap(s), ${state.steps} step(s), sorted=${state.found}. Complexity ${state.complexity}.`;
  }
  return `BFS from ${state.start} toward ${state.target}: visited ${state.visited.length} node(s), found=${state.found}. Complexity ${state.complexity}.`;
}
