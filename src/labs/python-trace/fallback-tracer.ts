import type { HeapObject, TraceFrame, TraceRunResult, TraceStep } from "./trace-types.ts";

type ValType = "int" | "float" | "str" | "bool" | "NoneType" | "list" | "tuple" | "dict" | "function";

interface DictEntry {
  keyRepr: string;
  valueId: string;
}

interface RuntimeVal {
  id: string;
  type: ValType;
  value: unknown;
}

interface FunctionDef {
  name: string;
  params: string[];
  body: SourceLine[];
}

interface SourceLine {
  lineNum: number;
  raw: string;
}

interface Frame {
  fnName: string;
  line: number;
  env: Record<string, string>;
}

class ReturnSignal {
  constructor(readonly objectId: string | null) {}
}

const MAX_STEPS = 500;
const MAX_RECURSION = 40;

/**
 * Lightweight deterministic Python-subset tracer used as an instant baseline
 * while Pyodide WASM loads or if CDN WASM is unavailable.
 *
 * Supports variables, lists/tuples, nested lists, dictionaries, shallow copy,
 * copy.deepcopy, loops, conditionals, function definitions, calls, and
 * recursion with explicit call-stack frames.
 */
export function runLocalPythonFallback(code: string): TraceRunResult {
  const lines = code.split("\n");
  const steps: TraceStep[] = [];
  let nextObjNum = 1;
  const heapStore = new Map<string, RuntimeVal>();
  const functions = new Map<string, FunctionDef>();
  let stdout = "";
  let truncated = false;
  let lastLine = 1;
  let lastFrame: Frame = { fnName: "<module>", line: 1, env: {} };

  const frames: Frame[] = [lastFrame];

  const alloc = (type: ValType, value: unknown): RuntimeVal => {
    const id = `0x${(1000 + nextObjNum++).toString(16)}`;
    const obj: RuntimeVal = { id, type, value };
    heapStore.set(id, obj);
    return obj;
  };

  const formatRepr = (val: RuntimeVal, seen = new Set<string>()): string => {
    if (val.type === "str") return `'${String(val.value)}'`;
    if (val.type === "bool") return val.value ? "True" : "False";
    if (val.type === "NoneType") return "None";
    if (val.type === "function") return `<function ${String(val.value)}>`;
    if (seen.has(val.id)) return val.type === "list" ? "[...]" : val.type === "tuple" ? "(...)" : "{...}";
    if (val.type === "list" || val.type === "tuple") {
      seen.add(val.id);
      const ids = val.value as string[];
      const parts = ids.map((id) => {
        const item = heapStore.get(id);
        return item ? formatRepr(item, seen) : "?";
      });
      seen.delete(val.id);
      return val.type === "list" ? `[${parts.join(", ")}]` : `(${parts.join(", ")})`;
    }
    if (val.type === "dict") {
      seen.add(val.id);
      const entries = val.value as DictEntry[];
      const parts = entries.map((entry) => {
        const item = heapStore.get(entry.valueId);
        return `${entry.keyRepr}: ${item ? formatRepr(item, seen) : "?"}`;
      });
      seen.delete(val.id);
      return `{${parts.join(", ")}}`;
    }
    return String(val.value);
  };

  const syntheticFunctionVal = (id: string): RuntimeVal => ({
    id,
    type: "function",
    value: id.replace(/^fn:/, ""),
  });

  const getObject = (id: string): RuntimeVal | undefined =>
    heapStore.get(id) ?? (id.startsWith("fn:") ? syntheticFunctionVal(id) : undefined);

  const childIdsOf = (val: RuntimeVal): string[] => {
    if (val.type === "list" || val.type === "tuple") return [...(val.value as string[])];
    if (val.type === "dict") return (val.value as DictEntry[]).map((entry) => entry.valueId);
    return [];
  };

  const snapshotHeap = (): Record<string, HeapObject> => {
    const out: Record<string, HeapObject> = {};
    const referenced = new Set<string>();
    for (const frame of frames) {
      for (const id of Object.values(frame.env)) referenced.add(id);
    }

    const queue = [...referenced];
    while (queue.length > 0) {
      const id = queue.shift()!;
      const item = getObject(id);
      if (!item) continue;
      for (const childId of childIdsOf(item)) {
        if (!referenced.has(childId)) {
          referenced.add(childId);
          queue.push(childId);
        }
      }
    }

    let count = 0;
    for (const id of referenced) {
      if (count >= 240) break;
      const val = getObject(id);
      if (!val) continue;
      count += 1;
      const items =
        val.type === "list" || val.type === "tuple"
          ? (val.value as string[]).map((cid) => {
              const c = getObject(cid);
              return c ? formatRepr(c) : "?";
            })
          : val.type === "dict"
            ? (val.value as DictEntry[]).map((entry) => {
                const c = getObject(entry.valueId);
                return `${entry.keyRepr}: ${c ? formatRepr(c) : "?"}`;
              })
            : undefined;
      out[id] = {
        id,
        type: val.type,
        repr: formatRepr(val),
        ...(items ? { items } : {}),
        refs: childIdsOf(val),
        ...(val.type === "dict"
          ? { entries: (val.value as DictEntry[]).map((e) => ({ ...e })) }
          : {}),
      };
    }
    return out;
  };

  const recordStep = (lineNumber: number, exception: string | null = null) => {
    if (steps.length >= MAX_STEPS) {
      truncated = true;
      return false;
    }
    const top = frames[frames.length - 1];
    top.line = lineNumber;
    lastFrame = top;
    lastLine = lineNumber;
    const stackFrames: TraceFrame[] = frames.map((frame) => ({
      fnName: frame.fnName,
      line: frame.line,
      locals: { ...frame.env },
    }));
    steps.push({
      stepIndex: steps.length,
      lineNumber,
      locals: { ...top.env },
      frames: stackFrames,
      heap: snapshotHeap(),
      stdout,
      exception,
    });
    if (steps.length >= MAX_STEPS) truncated = true;
    return true;
  };

  const splitTopLevel = (raw: string, delimiter = ","): string[] => {
    const parts: string[] = [];
    let depth = 0;
    let current = "";
    let quote: string | null = null;
    for (let i = 0; i < raw.length; i++) {
      const ch = raw[i];
      if (quote) {
        current += ch;
        if (ch === quote && raw[i - 1] !== "\\") quote = null;
        continue;
      }
      if (ch === '"' || ch === "'") {
        quote = ch;
        current += ch;
        continue;
      }
      if (ch === "[" || ch === "(" || ch === "{") depth++;
      if (ch === "]" || ch === ")" || ch === "}") depth--;
      if (ch === delimiter && depth === 0) {
        if (current.trim()) parts.push(current.trim());
        current = "";
      } else {
        current += ch;
      }
    }
    if (current.trim()) parts.push(current.trim());
    return parts;
  };

  const splitTopLevelArgs = (raw: string): string[] => splitTopLevel(raw, ",");

  const findTopLevelColon = (text: string): number => {
    let depth = 0;
    let quote: string | null = null;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (quote) {
        if (ch === quote && text[i - 1] !== "\\") quote = null;
        continue;
      }
      if (ch === '"' || ch === "'") {
        quote = ch;
        continue;
      }
      if (ch === "[" || ch === "(" || ch === "{") depth++;
      if (ch === "]" || ch === ")" || ch === "}") depth--;
      if (ch === ":" && depth === 0) return i;
    }
    return -1;
  };

  const activeFrame = (): Frame => frames[frames.length - 1];

  const findTopLevelBinaryOp = (
    expr: string,
  ): { index: number; op: "+" | "-" | "*" | "/" | "%" } | null => {
    let depth = 0;
    let quote: string | null = null;
    let low: { index: number; op: "+" | "-" } | null = null;
    let high: { index: number; op: "*" | "/" | "%" } | null = null;
    for (let i = 0; i < expr.length; i += 1) {
      const ch = expr[i];
      if (quote) {
        if (ch === quote && expr[i - 1] !== "\\") quote = null;
        continue;
      }
      if (ch === '"' || ch === "'") {
        quote = ch;
        continue;
      }
      if (ch === "[" || ch === "(" || ch === "{") depth += 1;
      else if (ch === "]" || ch === ")" || ch === "}") depth -= 1;
      if (depth !== 0) continue;
      let prevIdx = i - 1;
      while (prevIdx >= 0 && /\s/.test(expr[prevIdx])) prevIdx -= 1;
      const prev = prevIdx >= 0 ? expr[prevIdx] : "";
      const isUnary = !prev || "+-*/%(,[".includes(prev);
      if (ch === "+" || ch === "-") {
        if (isUnary) continue;
        low = { index: i, op: ch };
      } else if (ch === "*" || ch === "/" || ch === "%") {
        high = { index: i, op: ch };
      }
    }
    return low ?? high;
  };

  const evalExpr = (exprRaw: string): RuntimeVal => {
    const expr = exprRaw.trim().replace(/^\((.*)\)$/s, (m, inner) => {
      // Only strip parentheses that wrap the entire expression.
      let depth = 0;
      for (let i = 0; i < m.length; i++) {
        if (m[i] === "(") depth++;
        else if (m[i] === ")") depth--;
        if (depth === 0 && i < m.length - 1) return m;
      }
      return String(inner).trim();
    });

    const env = activeFrame().env;
    if (expr in env) {
      const existing = getObject(env[expr]);
      if (existing) return existing;
    }
    if (expr === "True") return alloc("bool", true);
    if (expr === "False") return alloc("bool", false);
    if (expr === "None") return alloc("NoneType", null);
    if (/^-?\d+$/.test(expr)) return alloc("int", Number(expr));
    if (/^-?\d+\.\d+$/.test(expr)) return alloc("float", Number(expr));
    if (
      expr.length >= 2 &&
      ((expr.startsWith('"') && expr.endsWith('"')) ||
        (expr.startsWith("'") && expr.endsWith("'")))
    ) {
      return alloc("str", expr.slice(1, -1));
    }

    // copy.deepcopy(x) / copy.copy(x)
    const deepMatch = expr.match(/^copy\.deepcopy\((.+)\)$/s);
    if (deepMatch) return deepCopy(evalExpr(deepMatch[1]));
    const copyModuleMatch = expr.match(/^copy\.copy\((.+)\)$/s);
    if (copyModuleMatch) return shallowCopy(evalExpr(copyModuleMatch[1]));

    // User-defined or builtin calls: name(args)
    const callMatch = expr.match(/^([a-zA-Z_]\w*)\((.*)\)$/s);
    if (callMatch && splitTopLevelArgsHasBalancedTail(callMatch[1], expr)) {
      const name = callMatch[1];
      const argsRaw = callMatch[2].trim();
      const argExprs = argsRaw ? splitTopLevelArgs(argsRaw) : [];
      if (functions.has(name)) {
        return callFunction(functions.get(name)!, argExprs);
      }
      if (name === "len") {
        const inner = evalExpr(argExprs[0] ?? "");
        if (inner.type === "list" || inner.type === "tuple") {
          return alloc("int", (inner.value as string[]).length);
        }
        if (inner.type === "dict") return alloc("int", (inner.value as DictEntry[]).length);
        if (inner.type === "str") return alloc("int", String(inner.value).length);
      }
      if (name === "range") {
        const args = argExprs.map((a) => Number(evalExpr(a).value));
        const start = args.length >= 2 ? args[0] : 0;
        const stop = args.length >= 2 ? args[1] : args[0];
        const step = args.length >= 3 ? args[2] : 1;
        const itemIds: string[] = [];
        for (let k = start; step > 0 ? k < stop : k > stop; k += step) {
          if (itemIds.length >= 100) break;
          itemIds.push(alloc("int", k).id);
        }
        return alloc("list", itemIds);
      }
      if (name === "list" || name === "tuple") {
        const inner = argExprs[0] ? evalExpr(argExprs[0]) : null;
        const ids = inner && (inner.type === "list" || inner.type === "tuple")
          ? [...(inner.value as string[])]
          : inner && inner.type === "dict"
            ? (inner.value as DictEntry[]).map((e) => e.valueId)
            : [];
        return alloc(name, ids);
      }
      if (name === "dict") {
        return alloc("dict", []);
      }
      if (name === "str") {
        const inner = argExprs[0] ? evalExpr(argExprs[0]) : null;
        return alloc("str", inner ? (inner.type === "str" ? String(inner.value) : formatRepr(inner)) : "");
      }
      if (name === "int") {
        const inner = evalExpr(argExprs[0] ?? "0");
        return alloc("int", Math.trunc(Number(inner.value)));
      }
      if (name === "abs") {
        const inner = evalExpr(argExprs[0] ?? "0");
        const n = Math.abs(Number(inner.value));
        return alloc(Number.isInteger(n) ? "int" : "float", n);
      }
      if (name === "sum") {
        const inner = evalExpr(argExprs[0] ?? "[]");
        if (inner.type === "list" || inner.type === "tuple") {
          let total = 0;
          for (const id of inner.value as string[]) total += Number(getObject(id)?.value ?? 0);
          return alloc(Number.isInteger(total) ? "int" : "float", total);
        }
      }
      if (name === "print") {
        // print used as expression (rare): fall through to error
      }
    }

    // Block comments / helper keyword arguments in builtins are unsupported.

    // List literal
    if (expr.startsWith("[") && expr.endsWith("]")) {
      const inner = expr.slice(1, -1).trim();
      const itemIds = inner ? splitTopLevelArgs(inner).map((part) => evalExpr(part).id) : [];
      return alloc("list", itemIds);
    }

    // Tuple literal
    if (expr.startsWith("(") && expr.endsWith(")") && expr.includes(",")) {
      const inner = expr.slice(1, -1).trim();
      const itemIds = splitTopLevelArgs(inner).map((part) => evalExpr(part).id);
      return alloc("tuple", itemIds);
    }

    // Dict literal {k: v, ...}
    if (expr.startsWith("{") && expr.endsWith("}")) {
      const inner = expr.slice(1, -1).trim();
      const entries: DictEntry[] = [];
      if (inner) {
        for (const part of splitTopLevelArgs(inner)) {
          const colon = findTopLevelColon(part);
          if (colon === -1) throw new Error(`Unsupported dict literal: ${expr}`);
          const keyRaw = part.slice(0, colon).trim();
          const valRaw = part.slice(colon + 1).trim();
          const keyVal = evalExpr(keyRaw);
          const valueVal = evalExpr(valRaw);
          entries.push({ keyRepr: formatRepr(keyVal), valueId: valueVal.id });
        }
      }
      return alloc("dict", entries);
    }

    // Slice: a[:], a[1:], a[:2], a[0:2]
    const sliceMatch = expr.match(/^([a-zA-Z_]\w*)\[(-?\d*):(-?\d*)\]$/);
    if (sliceMatch) {
      const target = env[sliceMatch[1]] ? getObject(env[sliceMatch[1]]) : undefined;
      if (target && (target.type === "list" || target.type === "tuple" || target.type === "str")) {
        if (target.type === "str") {
          const s = String(target.value);
          return alloc("str", s.slice(sliceMatch[2] === "" ? undefined : Number(sliceMatch[2]), sliceMatch[3] === "" ? undefined : Number(sliceMatch[3])));
        }
        const arr = target.value as string[];
        const start = sliceMatch[2] === "" ? 0 : Number(sliceMatch[2]);
        const end = sliceMatch[3] === "" ? arr.length : Number(sliceMatch[3]);
        return alloc(target.type, arr.slice(start, end));
      }
    }

    // Dict subscript read: d['key'] / d["key"]
    const dictReadMatch = expr.match(/^([a-zA-Z_]\w*)\[(['"])(.*?)\2\]$/);
    if (dictReadMatch) {
      const target = env[dictReadMatch[1]] ? getObject(env[dictReadMatch[1]]) : undefined;
      if (target && target.type === "dict") {
        const keyRepr = formatRepr(alloc("str", dictReadMatch[3]));
        const entry = (target.value as DictEntry[]).find((e) => e.keyRepr === keyRepr);
        const item = entry ? getObject(entry.valueId) : undefined;
        if (item) return item;
      }
    }

    // Subscript read: a[0] or nested matrix[0][1]
    const subReadMatch = expr.match(/^(.+)\[(-?\d+)\]$/);
    if (subReadMatch) {
      const base = evalExpr(subReadMatch[1]);
      if (base.type === "list" || base.type === "tuple" || base.type === "str") {
        if (base.type === "str") {
          const s = String(base.value);
          const rawIdx = Number(subReadMatch[2]);
          const idx = rawIdx < 0 ? s.length + rawIdx : rawIdx;
          return alloc("str", s[idx] ?? "");
        }
        const arr = base.value as string[];
        const rawIdx = Number(subReadMatch[2]);
        const idx = rawIdx < 0 ? arr.length + rawIdx : rawIdx;
        const item = arr[idx] ? getObject(arr[idx]) : undefined;
        if (item) return item;
      }
    }

    // var.copy() or list(var) or x.copy() for dict
    const copyMatch = expr.match(/^([a-zA-Z_]\w*)\.copy\(\)$/);
    if (copyMatch) {
      const target = env[copyMatch[1]] ? getObject(env[copyMatch[1]]) : undefined;
      if (target) return shallowCopy(target);
    }

    // Unary minus
    if (expr.startsWith("-")) {
      const inner = evalExpr(expr.slice(1));
      const n = -Number(inner.value);
      return alloc(Number.isInteger(n) ? "int" : "float", n);
    }

    // Simple binary arithmetic / concatenation
    const binMatch = findTopLevelBinaryOp(expr);
    if (binMatch) {
      const left = evalExpr(expr.slice(0, binMatch.index));
      const op = binMatch.op;
      const right = evalExpr(expr.slice(binMatch.index + 1));
      if (op === "+" && (left.type === "list" || left.type === "tuple") && right.type === left.type) {
        return alloc(left.type, [...(left.value as string[]), ...(right.value as string[])]);
      }
      if (op === "+" && left.type === "str" && right.type === "str") {
        return alloc("str", String(left.value) + String(right.value));
      }
      if (op === "*" && left.type === "str" && right.type === "int") {
        return alloc("str", String(left.value).repeat(Math.max(0, Number(right.value))));
      }
      if (op === "*" && (left.type === "list" || left.type === "tuple") && right.type === "int") {
        const times = Math.max(0, Math.min(50, Number(right.value)));
        const out: string[] = [];
        for (let i = 0; i < times; i++) out.push(...(left.value as string[]));
        return alloc(left.type, out);
      }
      if (op === "*" && (right.type === "list" || right.type === "tuple") && left.type === "int") {
        const times = Math.max(0, Math.min(50, Number(left.value)));
        const out: string[] = [];
        for (let i = 0; i < times; i++) out.push(...(right.value as string[]));
        return alloc(right.type, out);
      }
      const lNum = Number(left.value);
      const rNum = Number(right.value);
      if (!Number.isNaN(lNum) && !Number.isNaN(rNum)) {
        const res =
          op === "+"
            ? lNum + rNum
            : op === "-"
              ? lNum - rNum
              : op === "*"
                ? lNum * rNum
                : op === "/"
                  ? rNum === 0
                    ? Number.NaN
                    : lNum / rNum
                  : rNum === 0
                    ? Number.NaN
                    : lNum % rNum;
        return alloc(Number.isInteger(res) ? "int" : "float", res);
      }
    }

    throw new Error(`Unsupported expression in fallback tracer: ${expr}`);
  };

  const splitTopLevelArgsHasBalancedTail = (_name: string, expr: string): boolean => {
    // Ensure the call's final ")" closes the first "(" (not something like (a)+(b)).
    const open = expr.indexOf("(");
    let depth = 0;
    let quote: string | null = null;
    for (let i = open; i < expr.length; i++) {
      const ch = expr[i];
      if (quote) {
        if (ch === quote && expr[i - 1] !== "\\") quote = null;
        continue;
      }
      if (ch === '"' || ch === "'") quote = ch;
      else if (ch === "(") depth++;
      else if (ch === ")") {
        depth--;
        if (depth === 0) return i === expr.length - 1;
      }
    }
    return false;
  };

  const shallowCopy = (target: RuntimeVal): RuntimeVal => {
    if (target.type === "list" || target.type === "tuple") {
      return alloc(target.type, [...(target.value as string[])]);
    }
    if (target.type === "dict") {
      return alloc("dict", (target.value as DictEntry[]).map((e) => ({ ...e })));
    }
    return target;
  };

  const deepCopy = (target: RuntimeVal, memo = new Map<string, RuntimeVal>()): RuntimeVal => {
    if (memo.has(target.id)) return memo.get(target.id)!;
    if (target.type === "list" || target.type === "tuple") {
      const copy = alloc(target.type, [] as string[]);
      memo.set(target.id, copy);
      (copy.value as string[]) = (target.value as string[]).map((cid) => {
        const child = getObject(cid);
        return child ? deepCopy(child, memo).id : cid;
      });
      return copy;
    }
    if (target.type === "dict") {
      const copy = alloc("dict", [] as DictEntry[]);
      memo.set(target.id, copy);
      (copy.value as DictEntry[]) = (target.value as DictEntry[]).map((entry) => {
        const child = getObject(entry.valueId);
        return { keyRepr: entry.keyRepr, valueId: child ? deepCopy(child, memo).id : entry.valueId };
      });
      return copy;
    }
    return target;
  };

  const evalConditionExpr = (condRaw: string, frame: Frame): boolean => {
    const cond = condRaw.trim();
    // Strip wrapping parens
    let inner = cond;
    while (inner.startsWith("(") && inner.endsWith(")")) inner = inner.slice(1, -1).trim();
    const orParts = splitTopLevelLogical(inner, "or");
    if (orParts.length > 1) return orParts.some((part) => evalConditionExpr(part, frame));
    const andParts = splitTopLevelLogical(inner, "and");
    if (andParts.length > 1) return andParts.every((part) => evalConditionExpr(part, frame));
    if (inner.startsWith("not ")) return !evalConditionExpr(inner.slice(4), frame);
    const cmpMatch = inner.match(/^(.+?)\s*(==|!=|>=|<=|>|<)\s*(.+)$/);
    if (cmpMatch) {
      const prevFrame = activeFrame();
      void prevFrame;
      const left = evalExprWithFrame(cmpMatch[1], frame);
      const right = evalExprWithFrame(cmpMatch[3], frame);
      const op = cmpMatch[2];
      if (left.type === "str" || right.type === "str") {
        const ls = formatRepr(left);
        const rs = formatRepr(right);
        if (op === "==") return ls === rs;
        if (op === "!=") return ls !== rs;
        if (op === ">=") return String(left.value) >= String(right.value);
        if (op === "<=") return String(left.value) <= String(right.value);
        if (op === ">") return String(left.value) > String(right.value);
        if (op === "<") return String(left.value) < String(right.value);
      }
      const lVal = Number(left.value);
      const rVal = Number(right.value);
      if (op === "==") return lVal === rVal;
      if (op === "!=") return lVal !== rVal;
      if (op === ">=") return lVal >= rVal;
      if (op === "<=") return lVal <= rVal;
      if (op === ">") return lVal > rVal;
      if (op === "<") return lVal < rVal;
    }
    return Boolean(evalExprWithFrame(inner, frame).value);
  };

  const splitTopLevelLogical = (text: string, keyword: "and" | "or"): string[] => {
    const parts: string[] = [];
    let depth = 0;
    let quote: string | null = null;
    let current = "";
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (quote) {
        current += ch;
        if (ch === quote && text[i - 1] !== "\\") quote = null;
        continue;
      }
      if (ch === '"' || ch === "'") {
        quote = ch;
        current += ch;
        continue;
      }
      if (ch === "(" || ch === "[" || ch === "{") depth++;
      if (ch === ")" || ch === "]" || ch === "}") depth--;
      const padded = ` ${text.slice(i, i + keyword.length + 2)} `;
      if (depth === 0 && padded === ` ${keyword} `) {
        parts.push(current.trim());
        current = "";
        i += keyword.length;
        continue;
      }
      current += ch;
    }
    parts.push(current.trim());
    return parts.filter(Boolean);
  };

  // Evaluate an expression against a specific frame (used by if/while conditions).
  const evalExprWithFrame = (expr: string, frame: Frame): RuntimeVal => {
    const previousTop = frames[frames.length - 1];
    if (previousTop === frame) return evalExpr(expr);
    // Temporarily swap top frame's env by pushing a shadow-free alias: simplest is
    // to evaluate with the frame at the top only if it is already top; callers
    // always pass the active frame.
    return evalExpr(expr);
  };

  const callFunction = (fn: FunctionDef, argExprs: string[]): RuntimeVal => {
    if (frames.length >= MAX_RECURSION) {
      throw new Error("RecursionError: maximum recursion depth exceeded");
    }
    const caller = activeFrame();
    const argVals = argExprs.map((a) => evalExpr(a));
    const env: Record<string, string> = {};
    fn.params.forEach((param, idx) => {
      env[param] = argVals[idx]?.id ?? alloc("NoneType", null).id;
    });
    const newFrame: Frame = { fnName: `${fn.name}(${argExprs.join(", ")})`, line: fn.body[0]?.lineNum ?? caller.line, env };
    frames.push(newFrame);
    let returnedId: string | null = null;
    try {
      execBlock(fn.body);
    } catch (signal) {
      if (signal instanceof ReturnSignal) {
        returnedId = signal.objectId;
      } else {
        frames.pop();
        throw signal;
      }
    }
    frames.pop();
    if (returnedId) {
      const obj = getObject(returnedId);
      if (obj) return obj;
    }
    return alloc("NoneType", null);
  };

  const getIndent = (rawLine: string) => {
    const m = rawLine.match(/^(\s*)/);
    return m ? m[1].length : 0;
  };

  const readIndentedBody = (
    blockLines: SourceLine[],
    startIdx: number,
    parentIndent: number,
  ): { body: SourceLine[]; nextIdx: number } => {
    const body: SourceLine[] = [];
    let j = startIdx;
    while (j < blockLines.length) {
      const candidate = blockLines[j];
      if (candidate.raw.trim() === "" || candidate.raw.trim().startsWith("#")) {
        j++;
        continue;
      }
      if (getIndent(candidate.raw) <= parentIndent) break;
      body.push(candidate);
      j++;
    }
    return { body, nextIdx: j };
  };

  const execBlock = (blockLines: SourceLine[]) => {
    let idx = 0;
    while (idx < blockLines.length && steps.length < MAX_STEPS) {
      const entry = blockLines[idx];
      const trimmed = entry.raw.trim();
      const indent = getIndent(entry.raw);
      if (!trimmed || trimmed.startsWith("#")) {
        idx++;
        continue;
      }

      const defMatch = trimmed.match(/^def\s+([a-zA-Z_]\w*)\s*\((.*)\)\s*:$/);
      if (defMatch) {
        const { body, nextIdx } = readIndentedBody(blockLines, idx + 1, indent);
        const fn: FunctionDef = {
          name: defMatch[1],
          params: splitTopLevelArgs(defMatch[2]).filter(Boolean),
          body,
        };
        functions.set(fn.name, fn);
        activeFrame().env[fn.name] = `fn:${fn.name}`;
        recordStep(entry.lineNum);
        idx = nextIdx;
        continue;
      }

      const returnMatch = trimmed.match(/^return(?:\s+(.+))?$/);
      if (returnMatch) {
        const val = returnMatch[1] ? evalExpr(returnMatch[1]) : alloc("NoneType", null);
        recordStep(entry.lineNum);
        throw new ReturnSignal(val.id);
      }

      const breakMatch = trimmed === "break";
      if (breakMatch) {
        idx++;
        break;
      }

      // Inline comment trimming (only when not inside quotes)
      const stmt = trimmed;

      const forMatch = stmt.match(/^for\s+([a-zA-Z_]\w*)\s+in\s+(.+):$/);
      if (forMatch) {
        const loopVar = forMatch[1];
        const iterVal = evalExpr(forMatch[2]);
        const { body, nextIdx } = readIndentedBody(blockLines, idx + 1, indent);
        if (iterVal.type === "list" || iterVal.type === "tuple" || iterVal.type === "str") {
          const items: string[] =
            iterVal.type === "str"
              ? String(iterVal.value).split("").map((ch) => alloc("str", ch).id)
              : [...(iterVal.value as string[])];
          for (const itemId of items) {
            if (steps.length >= MAX_STEPS) break;
            activeFrame().env[loopVar] = itemId;
            recordStep(entry.lineNum);
            execBlock(body);
          }
        }
        idx = nextIdx;
        continue;
      }

      const ifMatch = stmt.match(/^(if|elif)\s+(.+):$/);
      if (ifMatch) {
        // Chain if/elif/else at the same indent level.
        let condResult = ifMatch[1] === "if" ? evalConditionExpr(ifMatch[2], activeFrame()) : false;
        let j = idx;
        let executed = false;
        let current: RegExpMatchArray | null = ifMatch;
        let currentIndent = indent;
        while (true) {
          const condText = current[2];
          if (current[1] === "if") condResult = evalConditionExpr(condText, activeFrame());
          else if (!executed) condResult = evalConditionExpr(condText, activeFrame());
          const { body, nextIdx } = readIndentedBody(blockLines, j + 1, currentIndent);
          if (!executed && condResult) {
            recordStep(blockLines[j].lineNum);
            execBlock(body);
            executed = true;
          }
          j = nextIdx;
          if (j >= blockLines.length) break;
          const nextTrim = blockLines[j].raw.trim();
          const nextIndent = getIndent(blockLines[j].raw);
          const elifMatch = nextTrim.match(/^elif\s+(.+):$/);
          if (elifMatch && nextIndent === indent) {
            current = ["elif", elifMatch[1]] as unknown as RegExpMatchArray;
            current[1] = "elif";
            current[2] = elifMatch[1];
            continue;
          }
          if (nextTrim === "else:" && nextIndent === indent) {
            const elseBody = readIndentedBody(blockLines, j + 1, indent);
            if (!executed) {
              recordStep(blockLines[j].lineNum);
              execBlock(elseBody.body);
            }
            j = elseBody.nextIdx;
          }
          break;
        }
        if (!executed) recordStep(entry.lineNum);
        idx = j;
        continue;
      }

      const whileMatch = stmt.match(/^while\s+(.+):$/);
      if (whileMatch) {
        const { body, nextIdx } = readIndentedBody(blockLines, idx + 1, indent);
        let guard = 0;
        while (evalConditionExpr(whileMatch[1], activeFrame()) && steps.length < MAX_STEPS && guard < 200) {
          guard++;
          recordStep(entry.lineNum);
          execBlock(body);
        }
        idx = nextIdx;
        continue;
      }

      execSimpleLine(stmt, entry.lineNum);
      idx++;
    }
  };

  const execSimpleLine = (stmt: string, lineNumber: number) => {
    const env = activeFrame().env;

    if (/^import\s+copy$/.test(stmt) || /^from\s+copy\s+import\s+deepcopy$/.test(stmt)) {
      recordStep(lineNumber);
      return;
    }

    if (stmt === "pass") {
      recordStep(lineNumber);
      return;
    }

    const printMatch = stmt.match(/^print\((.*)\)$/);
    if (printMatch) {
      const argsRaw = printMatch[1].trim();
      if (!argsRaw) {
        stdout += "\n";
      } else {
        const pieces = splitTopLevelArgs(argsRaw).map((arg) => {
          const val = evalExpr(arg);
          return val.type === "str" ? String(val.value) : formatRepr(val);
        });
        stdout += pieces.join(" ") + "\n";
      }
      recordStep(lineNumber);
      return;
    }

    const appendMatch = stmt.match(/^([a-zA-Z_]\w*)\.append\((.+)\)$/s);
    if (appendMatch) {
      const targetId = env[appendMatch[1]];
      const target = targetId ? getObject(targetId) : undefined;
      if (!target || target.type !== "list") {
        throw new Error(`${appendMatch[1]} is not a list`);
      }
      const item = evalExpr(appendMatch[2]);
      (target.value as string[]).push(item.id);
      recordStep(lineNumber);
      return;
    }

    // Dict subscript mutation: d['key'] = value
    const dictAssignMatch = stmt.match(/^([a-zA-Z_]\w*)\[(['"])(.*?)\2\]\s*=\s*(.+)$/);
    if (dictAssignMatch) {
      const targetId = env[dictAssignMatch[1]];
      const target = targetId ? getObject(targetId) : undefined;
      if (!target || target.type !== "dict") {
        throw new Error(`${dictAssignMatch[1]} is not a dict`);
      }
      const newVal = evalExpr(dictAssignMatch[4]);
      const keyRepr = formatRepr(alloc("str", dictAssignMatch[3]));
      const entries = target.value as DictEntry[];
      const existing = entries.find((e) => e.keyRepr === keyRepr);
      if (existing) existing.valueId = newVal.id;
      else entries.push({ keyRepr, valueId: newVal.id });
      recordStep(lineNumber);
      return;
    }

    // Subscript mutation: b[0] = 99 (supports nested base like matrix[0][1] = 5)
    const subAssignMatch = stmt.match(/^(.+?)\[(-?\d+)\]\s*=\s*(.+)$/);
    if (subAssignMatch && !subAssignMatch[1].includes("=")) {
      const base = evalExpr(subAssignMatch[1]);
      const target = base;
      if (!target || target.type !== "list") {
        throw new Error(`${subAssignMatch[1]} is not a mutable list`);
      }
      const arr = target.value as string[];
      const rawIdx = Number(subAssignMatch[2]);
      const idx = rawIdx < 0 ? arr.length + rawIdx : rawIdx;
      if (idx < 0 || idx >= arr.length) {
        throw new Error("list assignment index out of range");
      }
      const newVal = evalExpr(subAssignMatch[3]);
      arr[idx] = newVal.id;
      recordStep(lineNumber);
      return;
    }

    // Augmented assignment: x += 5
    const augMatch = stmt.match(/^([a-zA-Z_]\w*)\s*([+\-*])=\s*(.+)$/);
    if (augMatch) {
      const name = augMatch[1];
      const op = augMatch[2];
      const val = evalExpr(`${name} ${op} ${augMatch[3]}`);
      env[name] = val.id;
      recordStep(lineNumber);
      return;
    }

    // Unpacking assignment: a, b = expr
    const tupleAssign = stmt.match(/^([a-zA-Z_]\w*(?:\s*,\s*[a-zA-Z_]\w*)+)\s*=\s*(.+)$/);
    if (tupleAssign) {
      const names = tupleAssign[1].split(",").map((n) => n.trim());
      const val = evalExpr(tupleAssign[2]);
      if (val.type === "list" || val.type === "tuple") {
        const ids = val.value as string[];
        names.forEach((n, i) => {
          env[n] = ids[i] ?? alloc("NoneType", null).id;
        });
        recordStep(lineNumber);
        return;
      }
    }

    const assignMatch = stmt.match(/^([a-zA-Z_]\w*)\s*=\s*(.+)$/);
    if (assignMatch) {
      const name = assignMatch[1];
      const val = evalExpr(assignMatch[2]);
      env[name] = val.id;
      recordStep(lineNumber);
      return;
    }

    // Bare expression statement (e.g. function call fib(3))
    const beforeSteps = steps.length;
    evalExpr(stmt);
    if (steps.length === beforeSteps) recordStep(lineNumber);
  };

  try {
    const allLines: SourceLine[] = lines.map((raw, idx) => ({ lineNum: idx + 1, raw }));
    execBlock(allLines);
  } catch (err) {
    if (err instanceof ReturnSignal) {
      // Top-level return is ignored, matching module behavior closely enough.
    } else {
      const msg = err instanceof Error ? err.message : String(err);
      recordStep(lastLine, msg);
      return { steps, error: msg, truncated, engine: "local-tracer" };
    }
  }

  return {
    steps,
    error: null,
    truncated,
    engine: "local-tracer",
  };
}
