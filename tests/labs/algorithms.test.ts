import { describe, it, expect } from "vitest";
import {
  BFS_GRAPH,
  BINARY_SEARCH_ARRAY,
  BUBBLE_SORT_ARRAY,
  applyAlgorithmStep,
  binarySearchIsSorted,
  createInitialAlgorithmsState,
  evaluateAlgorithmsCondition,
  runAlgorithmToCompletion,
  runBfs,
  runBinarySearch,
  runBubbleSort,
  stepBinarySearch,
  stepBubbleSort,
  type AlgorithmsLabState,
} from "../../src/labs/algorithms/algorithms-logic.ts";

function state(overrides: Partial<AlgorithmsLabState> = {}): AlgorithmsLabState {
  return { ...createInitialAlgorithmsState({}), ...overrides };
}

describe("algorithms traces", () => {
  it("finds 23 in the fixed sorted array within 4 comparisons", () => {
    expect(binarySearchIsSorted(BINARY_SEARCH_ARRAY)).toBe(true);
    const result = runBinarySearch(BINARY_SEARCH_ARRAY, 23);
    expect(result.found).toBe(true);
    expect(result.comparisons).toBeLessThanOrEqual(4);
    expect(result.comparisons).toBe(3);

    let current = createInitialAlgorithmsState({
      algorithm: "binary_search",
      array: [...BINARY_SEARCH_ARRAY],
      target: 23,
    });
    for (let i = 0; i < 10 && !current.found; i += 1) {
      current = applyAlgorithmStep(current);
    }
    expect(current.found).toBe(true);
    expect(current.comparisons).toBeLessThanOrEqual(4);
    expect(evaluateAlgorithmsCondition(current, "algorithm_is:binary_search&&target_found&&comparisons_lte:4")).toBe(true);
  });

  it("rejects unsorted arrays for binary search", () => {
    const unsorted = [5, 1, 9, 3];
    expect(binarySearchIsSorted(unsorted)).toBe(false);
    expect(runBinarySearch(unsorted, 3).found).toBe(false);
    const step = stepBinarySearch(unsorted, 3, 0);
    expect(step.done).toBe(true);
    expect(step.found).toBe(false);
  });

  it("sorts the fixed array with exactly 4 swaps deterministically", () => {
    const result = runBubbleSort(BUBBLE_SORT_ARRAY);
    expect(result.array).toEqual([1, 2, 4, 5, 8]);
    expect(result.swaps).toBe(4);
    expect(result.sorted).toBe(true);

    const firstPass = stepBubbleSort(BUBBLE_SORT_ARRAY);
    expect(firstPass.swaps).toBe(3);
    expect(firstPass.array).toEqual([1, 4, 2, 5, 8]);
    const secondPass = stepBubbleSort(firstPass.array);
    expect(secondPass.done).toBe(true);
    expect(secondPass.array).toEqual([1, 2, 4, 5, 8]);
    expect(firstPass.swaps + secondPass.swaps).toBe(4);

    const done = runAlgorithmToCompletion(
      state({ algorithm: "bubble_sort", array: [...BUBBLE_SORT_ARRAY] }),
    );
    expect(done.array).toEqual([1, 2, 4, 5, 8]);
    expect(done.comparisons).toBe(9);
    expect(done.swaps).toBe(4);
    expect(done.found).toBe(true);
    expect(evaluateAlgorithmsCondition(done, "algorithm_is:bubble_sort&&array_sorted&&swaps_lte:4")).toBe(true);
  });

  it("traverses BFS in deterministic alphabetical-neighbour order and finds E after 5 visits", () => {
    expect(Object.keys(BFS_GRAPH)).toEqual(["A", "B", "C", "D", "E"]);
    const result = runBfs("A", "E");
    expect(result.found).toBe(true);
    expect(result.visited).toEqual(["A", "B", "C", "D", "E"]);
    expect(result.visitedCount).toBe(5);

    let current = createInitialAlgorithmsState({ algorithm: "bfs", start: "A", target: "E" });
    for (let i = 0; i < 8; i += 1) {
      current = applyAlgorithmStep(current);
    }
    expect(current.found).toBe(true);
    expect(current.visited).toEqual(["A", "B", "C", "D", "E"]);
    expect(evaluateAlgorithmsCondition(current, "algorithm_is:bfs&&target_found&&visited_count_lte:5")).toBe(true);
  });
});

describe("algorithms verbs", () => {
  it("covers every verb with true and false vectors", () => {
    const sortedDone = state({
      algorithm: "bubble_sort",
      array: [1, 2, 4, 5, 8],
      found: true,
      steps: 2,
      comparisons: 9,
      swaps: 4,
      complexity: "O(n²)",
    });
    expect(evaluateAlgorithmsCondition(sortedDone, "algorithm_is:bubble_sort")).toBe(true);
    expect(evaluateAlgorithmsCondition(sortedDone, "algorithm_is:bfs")).toBe(false);
    expect(evaluateAlgorithmsCondition(sortedDone, "target_found")).toBe(true);
    expect(evaluateAlgorithmsCondition(sortedDone, "comparisons_lte:9")).toBe(true);
    expect(evaluateAlgorithmsCondition(sortedDone, "comparisons_lte:8")).toBe(false);
    expect(evaluateAlgorithmsCondition(sortedDone, "swaps_lte:4")).toBe(true);
    expect(evaluateAlgorithmsCondition(sortedDone, "swaps_lte:3")).toBe(false);
    expect(evaluateAlgorithmsCondition(sortedDone, "array_sorted")).toBe(true);
    expect(evaluateAlgorithmsCondition(sortedDone, "steps_gte:2")).toBe(true);
    expect(evaluateAlgorithmsCondition(sortedDone, "steps_gte:3")).toBe(false);
    expect(evaluateAlgorithmsCondition(sortedDone, "complexity_is:n_squared")).toBe(true);
    expect(evaluateAlgorithmsCondition(sortedDone, "complexity_is:log_n")).toBe(false);

    const bfs = state({
      algorithm: "bfs",
      start: "A",
      target: "E",
      found: true,
      visited: ["A", "B", "C", "D", "E"],
      complexity: "O(V+E)",
    });
    expect(evaluateAlgorithmsCondition(bfs, "visited_count_lte:5")).toBe(true);
    expect(evaluateAlgorithmsCondition(bfs, "visited_count_lte:4")).toBe(false);
    expect(evaluateAlgorithmsCondition(bfs, "array_sorted")).toBe(false);
    expect(evaluateAlgorithmsCondition(bfs, "complexity_is:v_plus_e")).toBe(true);

    const binary = state({
      algorithm: "binary_search",
      array: [...BINARY_SEARCH_ARRAY],
      target: 23,
      found: true,
      comparisons: 3,
      complexity: "O(log n)",
    });
    expect(evaluateAlgorithmsCondition(binary, "comparisons_lte:4")).toBe(true);
    expect(evaluateAlgorithmsCondition(binary, "array_sorted")).toBe(false);
    expect(evaluateAlgorithmsCondition(binary, "target_found")).toBe(true);
    expect(evaluateAlgorithmsCondition(binary, "complexity_is:log_n")).toBe(true);
  });

  it("initial states fail their seed assessments before running", () => {
    const binary = createInitialAlgorithmsState({ algorithm: "binary_search", array: [...BINARY_SEARCH_ARRAY], target: 23 });
    expect(binary.found).toBe(false);
    expect(binary.comparisons).toBe(0);
    expect(evaluateAlgorithmsCondition(binary, "algorithm_is:binary_search&&target_found&&comparisons_lte:4")).toBe(false);
    const bubble = createInitialAlgorithmsState({ algorithm: "bubble_sort", array: [...BUBBLE_SORT_ARRAY], target: 0 });
    expect(bubble.found).toBe(false);
    expect(bubble.swaps).toBe(0);
    expect(evaluateAlgorithmsCondition(bubble, "array_sorted")).toBe(false);
    expect(evaluateAlgorithmsCondition(bubble, "algorithm_is:bubble_sort&&array_sorted&&swaps_lte:4")).toBe(false);
    const bfs = createInitialAlgorithmsState({ algorithm: "bfs", start: "A", target: "E" });
    expect(bfs.found).toBe(false);
    expect(evaluateAlgorithmsCondition(bfs, "algorithm_is:bfs&&target_found&&visited_count_lte:5")).toBe(false);
  });

  it("clamps array length to 32", () => {
    const longArray = Array.from({ length: 40 }, (_, i) => i);
    const created = createInitialAlgorithmsState({ algorithm: "bubble_sort", array: longArray });
    expect(created.array).toHaveLength(32);
  });
});
