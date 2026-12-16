import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { AlertTriangle, CheckCircle2, Database, Play, RotateCcw } from "lucide-react";
import type { Topic } from "../../curriculum/schema.ts";
import type { LabController, LabStateSnapshot } from "../registry.ts";
import { SQL_LIMITS, SQL_TABLES } from "./schema.ts";
import {
  analyzeQuery,
  applyQueryEdit,
  applyQueryResult,
  createInitialSqlState,
  describeSqlState,
  evaluateSqlCondition,
  expectedResultFor,
  resultMatchesExpected,
  type SqlLabState,
} from "./sql-logic.ts";

interface Props {
  topic: Topic;
  ref?: Ref<LabController>;
  onStateChange?: (snapshot: LabStateSnapshot) => void;
  predictionUnlocked?: boolean;
}

interface WorkerResponse {
  columns: string[];
  rows: unknown[][];
  error: string | null;
}

export function SqlQueryLab({ topic, ref, onStateChange, predictionUnlocked = true }: Props) {
  const cfg = topic.initialLabConfig ?? {};
  const [state, setState] = useState<SqlLabState>(() => createInitialSqlState(cfg));
  const [lastAction, setLastAction] = useState("loaded_topic");
  const [workerStatus, setWorkerStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [workerError, setWorkerError] = useState<string | null>(null);
  const [pendingRun, setPendingRun] = useState(false);
  const workerRef = useRef<Worker | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  const terminateWorker = () => {
    workerRef.current?.terminate();
    workerRef.current = null;
  };

  const ensureWorker = useCallback((): Worker | null => {
    if (workerRef.current) return workerRef.current;
    if (typeof Worker === "undefined") {
      setWorkerError("SQL worker is not available in this environment. The Run button needs a browser.");
      setWorkerStatus("error");
      return null;
    }
    try {
      setWorkerStatus("loading");
      const worker = new Worker(new URL("./sql-worker.ts", import.meta.url), { type: "module" });
      worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
        const response = event.data;
        setWorkerStatus("ready");
        setPendingRun(false);
        setState((prev) => applyQueryResult(prev, response));
        setLastAction("run_query");
      };
      worker.onerror = (event) => {
        setPendingRun(false);
        setWorkerStatus("error");
        setWorkerError(event.message || "SQL worker failed to load the local WASM engine.");
        worker.terminate();
        workerRef.current = null;
      };
      workerRef.current = worker;
      return worker;
    } catch (error) {
      setWorkerStatus("error");
      setWorkerError(error instanceof Error ? error.message : "Unable to start SQL worker.");
      return null;
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (!workerRef.current) ensureWorker();
    }, 150);
    return () => {
      clearTimeout(timer);
      terminateWorker();
    };
  }, [ensureWorker]);

  useEffect(() => {
    setState(createInitialSqlState(topic.initialLabConfig ?? {}));
    setLastAction("loaded_topic");
  }, [topic.id, topic.initialLabConfig]);

  const runQuery = useCallback(
    (queryText?: string) => {
      if (!predictionUnlocked) return;
      const text = (queryText ?? stateRef.current.query).slice(0, SQL_LIMITS.maxQueryChars);
      if (queryText !== undefined) {
        setState((prev) => applyQueryEdit(prev, text));
      }
      const worker = ensureWorker();
      if (!worker) return;
      setPendingRun(true);
      setWorkerError(null);
      worker.postMessage({ query: text });
    },
    [ensureWorker, predictionUnlocked],
  );

  const buildSnapshot = useCallback((): LabStateSnapshot => {
    const summaryText = describeSqlState(state, topic.id);
    return {
      labId: "sql-query",
      summaryText,
      structuredState: {
        query: state.query,
        columns: state.columns,
        rowCount: state.rowCount,
        queryCount: state.queryCount,
        error: state.error,
        ...analyzeQuery(state.query),
      },
      lastUserAction: lastAction,
      error: state.error,
    };
  }, [lastAction, state, topic.id]);

  useEffect(() => {
    onStateChange?.(buildSnapshot());
  }, [buildSnapshot, onStateChange]);

  useImperativeHandle(
    ref,
    () => ({
      executeCommand(action: string, payload: Record<string, unknown>) {
        setLastAction(`labCommand:${action}`);
        if (action === "restore_snapshot") {
          const snap = payload.snapshot && typeof payload.snapshot === "object"
            ? (payload.snapshot as { structuredState?: Record<string, unknown> })
            : null;
          const restored = (snap?.structuredState ?? payload) as Record<string, unknown>;
          setState((prev) => ({
            ...prev,
            query: typeof restored.query === "string" ? restored.query.slice(0, SQL_LIMITS.maxQueryChars) : prev.query,
            resultRows: Array.isArray(restored.resultRows) ? (restored.resultRows as unknown[][]) : [],
            rowCount: typeof restored.rowCount === "number" ? restored.rowCount : 0,
            columns: Array.isArray(restored.columns) ? (restored.columns as string[]) : [],
            error: typeof restored.error === "string" ? restored.error : null,
            queryCount: typeof restored.queryCount === "number" ? restored.queryCount : 0,
          }));
          return;
        }
        if (action === "set_query" && typeof payload.query === "string") {
          setState((prev) => applyQueryEdit(prev, payload.query as string));
          return;
        }
        if (action === "run_query") {
          const queryText = typeof payload.query === "string" ? payload.query : undefined;
          runQuery(queryText);
          return;
        }
        if (action === "reset_query") {
          setState(createInitialSqlState(topic.initialLabConfig ?? {}));
          setLastAction("reset_query");
          return;
        }
      },
      getSnapshot: buildSnapshot,
      checkCondition(expectedCondition: string) {
        return evaluateSqlCondition(state, expectedCondition, topic.id);
      },
    }),
    [buildSnapshot, runQuery, state, topic.id, topic.initialLabConfig],
  );

  const editQuery = (value: string) => {
    if (!predictionUnlocked) return;
    setState((prev) => applyQueryEdit(prev, value));
    setLastAction("edited_query");
  };

  const expected = expectedResultFor(topic.id);
  const matches = state.queryCount > 0 && state.error === null && resultMatchesExpected(topic.id, state.columns, state.resultRows);
  const flags = analyzeQuery(state.query);

  return (
    <div className="flex flex-col gap-4 w-full">
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] gap-4">
        <section className="border border-slate-200 rounded-xl bg-white p-3 space-y-2">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
            <Database className="w-3.5 h-3.5 text-sky-600" aria-hidden="true" />
            Schema browser
          </h3>
          <div className="space-y-2 text-xs">
            {SQL_TABLES.map((table) => (
              <details key={table.name} className="rounded-lg border border-slate-200 bg-slate-50 p-2" open={table.name === "customers"}>
                <summary className="cursor-pointer font-mono font-semibold text-slate-800">
                  {table.name} ({table.rows.length} rows)
                </summary>
                <table className="w-full text-[11px] text-left mt-2">
                  <caption className="sr-only">{table.name} columns and sample rows</caption>
                  <thead>
                    <tr className="text-[10px] uppercase tracking-wide text-slate-500">
                      {table.columns.map((column) => (
                        <th key={column.name} scope="col" className="py-1 pr-2 font-semibold">{column.name}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {table.rows.slice(0, 5).map((row, rowIndex) => (
                      <tr key={rowIndex}>
                        {row.map((cell, cellIndex) => (
                          <td key={cellIndex} className="py-1 pr-2 font-mono text-slate-700">{String(cell)}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </details>
            ))}
          </div>
        </section>

        <section className="border border-slate-200 rounded-xl bg-white p-3 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-800">Query editor</h3>
            <span className="text-[11px] text-slate-500">
              {state.query.length}/{SQL_LIMITS.maxQueryChars} chars · {state.queryCount} run(s)
            </span>
          </div>
          <textarea
            aria-label="SQL query"
            value={state.query}
            disabled={!predictionUnlocked}
            onChange={(event) => editQuery(event.target.value)}
            rows={6}
            spellCheck={false}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs leading-relaxed text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-60"
          />
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => runQuery()}
              disabled={!predictionUnlocked || pendingRun}
              className="inline-flex items-center gap-1.5 min-h-9 px-3 py-1.5 text-xs font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
            >
              <Play className="w-3.5 h-3.5" aria-hidden="true" />
              {pendingRun ? "Running…" : "Run query"}
            </button>
            <button
              type="button"
              onClick={() => {
                if (!predictionUnlocked) return;
                setState(createInitialSqlState(topic.initialLabConfig ?? {}));
                setLastAction("reset_query");
              }}
              disabled={!predictionUnlocked}
              className="inline-flex items-center gap-1 min-h-9 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Reset query
            </button>
            <span className="text-[11px] font-mono text-slate-500">
              {[flags.usesWhere && "WHERE", flags.usesJoin && "JOIN", flags.usesGroupBy && "GROUP BY", flags.usesHaving && "HAVING", flags.usesOrderBy && "ORDER BY", flags.usesSelectStar && "SELECT *"]
                .filter(Boolean)
                .join(" · ") || "no clause flags"}
            </span>
          </div>
          {workerStatus === "error" || workerError ? (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              <span>{workerError ?? "SQL engine failed to load."}</span>
              <button
                type="button"
                onClick={() => {
                  terminateWorker();
                  setWorkerError(null);
                  ensureWorker();
                }}
                className="min-h-8 px-2.5 py-1 rounded-md border border-rose-300 bg-white text-xs font-medium text-rose-800"
              >
                Retry
              </button>
            </div>
          ) : null}
        </section>
      </div>

      <div role="status" aria-live="polite" className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
        {state.error ? (
          <span className="inline-flex items-center gap-1.5 text-rose-700">
            <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
            {state.error}
          </span>
        ) : state.queryCount === 0 ? (
          <span>Write a SELECT query and choose Run query to see results.</span>
        ) : (
          <span>
            {state.rowCount} row(s) returned{matches ? " · matches expected" : ""}
          </span>
        )}
      </div>

      <section className="border border-slate-200 rounded-xl bg-white p-3 space-y-3">
        <h3 className="text-sm font-semibold text-slate-800">Result</h3>
        {state.columns.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <caption className="text-left text-[11px] font-semibold text-slate-700 mb-1.5">
                Actual query result ({state.rowCount} row(s))
              </caption>
              <thead>
                <tr className="text-[10px] uppercase tracking-wide text-slate-500">
                  {state.columns.map((column, index) => (
                    <th key={`${column}-${index}`} scope="col" className="py-1 pr-2 font-semibold">{column}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {state.resultRows.map((row, rowIndex) => (
                  <tr key={rowIndex}>
                    {row.map((cell, cellIndex) => (
                      <td key={cellIndex} className="py-1 pr-2 font-mono text-slate-700">{cell === null ? "NULL" : String(cell)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-xs text-slate-500">No result yet.</p>
        )}

        {expected ? (
          <div className="space-y-2 border-t border-slate-100 pt-3">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {matches ? (
                <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Result matches the expected fixture
                </span>
              ) : (
                <span className="text-slate-600">Expected-vs-actual diff</span>
              )}
            </div>
            <table className="w-full text-xs text-left">
              <caption className="text-left text-[11px] font-semibold text-slate-700 mb-1.5">
                Expected result {expected.orderMatters ? "(row order matters)" : "(row order does not matter)"}
              </caption>
              <thead>
                <tr className="text-[10px] uppercase tracking-wide text-slate-500">
                  {expected.columns.map((column, index) => (
                    <th key={`${column}-${index}`} scope="col" className="py-1 pr-2 font-semibold">{column}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {expected.rows.map((row, rowIndex) => (
                  <tr key={rowIndex}>
                    {row.map((cell, cellIndex) => (
                      <td key={cellIndex} className="py-1 pr-2 font-mono text-slate-700">{String(cell)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>

      <p className="text-[11px] text-slate-500 leading-relaxed">
        Scope note: one SELECT/WITH statement against a fixed read-only in-memory database ({SQL_LIMITS.maxRows} row /{" "}
        {SQL_LIMITS.maxColumns} column limits). Query runs in a local worker; only its local WASM asset is loaded, with no network requests or writes.
      </p>
    </div>
  );
}
