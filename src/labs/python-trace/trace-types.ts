import { evaluateConditionExpression } from "../condition-expression.ts";

export interface HeapObject {
  id: string;
  type: string;
  repr: string;
  items?: string[];
  refs: string[];
  /** Key/value references for dict entries so nested dict values can be drawn as arrows. */
  entries?: Array<{ keyRepr: string; valueId: string }>;
}

export interface TraceFrame {
  fnName: string;
  line: number;
  locals: Record<string, string>;
}

export interface TraceStep {
  stepIndex: number;
  lineNumber: number;
  locals: Record<string, string>;
  /** Active Python call stack from outermost (<module>) to innermost frame. */
  frames?: TraceFrame[];
  heap: Record<string, HeapObject>;
  stdout: string;
  exception?: string | null;
}

export interface TraceRunResult {
  steps: TraceStep[];
  error: string | null;
  truncated: boolean;
  engine: "pyodide" | "local-tracer";
}

function resolveVariableValue(step: TraceStep, varName: string): HeapObject | undefined {
  const objId = step.locals[varName];
  if (!objId) return undefined;
  return step.heap[objId];
}

function normalizePythonRepr(value: string): string {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith("[") && trimmed.endsWith("]")) ||
    (trimmed.startsWith("{") && trimmed.endsWith("}")) ||
    (trimmed.startsWith("(") && trimmed.endsWith(")"))
  ) {
    // Python repr() inserts spaces after commas/colons; ignore all whitespace when
    // comparing list/dict/tuple literals so equivalent formatting matches.
    return trimmed.replace(/\s+/g, "");
  }
  return trimmed;
}

function evalSinglePythonCondition(step: TraceStep | undefined, cond: string): boolean {
  if (!step) return false;
  const trimmed = cond.trim();

  if (trimmed.startsWith("var_equals:")) {
    const rest = trimmed.slice("var_equals:".length);
    const eqIdx = rest.indexOf("=");
    if (eqIdx === -1) return false;
    const varName = rest.slice(0, eqIdx).trim();
    const expected = rest.slice(eqIdx + 1).trim();
    const obj = resolveVariableValue(step, varName);
    if (!obj) return false;
    return normalizePythonRepr(obj.repr) === normalizePythonRepr(expected);
  }

  if (trimmed.startsWith("var_len:")) {
    const rest = trimmed.slice("var_len:".length);
    const eqIdx = rest.indexOf("=");
    if (eqIdx === -1) return false;
    const varName = rest.slice(0, eqIdx).trim();
    const expectedLen = Number(rest.slice(eqIdx + 1).trim());
    const obj = resolveVariableValue(step, varName);
    if (!obj || !obj.items) return false;
    return obj.items.length === expectedLen;
  }

  if (trimmed.startsWith("aliased_same_heap:")) {
    const [a, b] = trimmed.slice("aliased_same_heap:".length).split(",").map((s) => s.trim());
    if (!a || !b) return false;
    return Boolean(step.locals[a] && step.locals[a] === step.locals[b]);
  }

  if (trimmed.startsWith("distinct_heap:")) {
    const [a, b] = trimmed.slice("distinct_heap:".length).split(",").map((s) => s.trim());
    if (!a || !b) return false;
    return Boolean(step.locals[a] && step.locals[b] && step.locals[a] !== step.locals[b]);
  }

  if (trimmed.startsWith("stdout_contains:")) {
    const expected = trimmed.slice("stdout_contains:".length);
    return step.stdout.includes(expected);
  }

  if (trimmed.startsWith("line_gte:")) {
    const target = Number(trimmed.slice("line_gte:".length));
    return step.lineNumber >= target;
  }

  if (trimmed.startsWith("step_gte:")) {
    const target = Number(trimmed.slice("step_gte:".length));
    return step.stepIndex >= target;
  }

  if (trimmed.startsWith("var_exists:")) {
    const varName = trimmed.slice("var_exists:".length).trim();
    return Boolean(varName && step.locals[varName]);
  }

  if (trimmed.startsWith("frame_depth_gte:")) {
    const target = Number(trimmed.slice("frame_depth_gte:".length));
    return (step.frames?.length ?? 1) >= target;
  }

  return false;
}

export function evaluatePythonCondition(step: TraceStep | undefined, condition: string): boolean {
  return evaluateConditionExpression(condition, (atom) =>
    evalSinglePythonCondition(step, atom),
  );
}
