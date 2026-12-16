import { evaluateConditionExpression } from "../condition-expression.ts";
import { sqlErrorToken } from "./schema.ts";

export interface SqlLabState {
  query: string;
  resultRows: unknown[][];
  rowCount: number;
  columns: string[];
  error: string | null;
  queryCount: number;
  usesJoin: boolean;
  usesGroupBy: boolean;
  usesHaving: boolean;
  usesWhere: boolean;
  usesOrderBy: boolean;
  usesSelectStar: boolean;
}

export interface QueryAnalysis {
  usesJoin: boolean;
  usesGroupBy: boolean;
  usesHaving: boolean;
  usesWhere: boolean;
  usesOrderBy: boolean;
  usesSelectStar: boolean;
}

/** Expected fixture results keyed by seed topic id. */
export interface ExpectedResult {
  columns: string[];
  rows: Array<Array<string | number>>;
  /** When true, row order must match exactly (e.g. ORDER BY seeds). */
  orderMatters: boolean;
}

export const EXPECTED_RESULTS: Record<string, ExpectedResult> = {
  "cs.sql.filter_sort": {
    columns: ["name", "city"],
    rows: [
      ["Ada", "Berlin"],
      ["Cy", "Berlin"],
    ],
    orderMatters: true,
  },
  "cs.sql.join": {
    columns: ["name", "name"],
    rows: [
      ["Ada", "Keyboard"],
      ["Ada", "Notebook"],
      ["Ben", "Mouse"],
      ["Cy", "Pen"],
      ["Cy", "Keyboard"],
    ],
    orderMatters: true,
  },
  "cs.sql.group_having": {
    columns: ["category", "units"],
    rows: [
      ["electronics", 4],
      ["stationery", 15],
    ],
    orderMatters: false,
  },
};

export function expectedResultFor(topicId: string): ExpectedResult | null {
  return EXPECTED_RESULTS[topicId] ?? null;
}

/**
 * Strips string literals and SQL comments so structural keywords inside them
 * are ignored. Replaces them with spaces to preserve token boundaries.
 */
export function stripSqlLiteralsAndComments(query: string): string {
  let out = "";
  let i = 0;
  while (i < query.length) {
    const ch = query[i];
    const next = query[i + 1];
    if (ch === "-" && next === "-") {
      i += 2;
      while (i < query.length && query[i] !== "\n") i += 1;
      out += " ";
      continue;
    }
    if (ch === "/" && next === "*") {
      i += 2;
      while (i < query.length && !(query[i] === "*" && query[i + 1] === "/")) i += 1;
      i += 2;
      out += " ";
      continue;
    }
    if (ch === "'") {
      i += 1;
      while (i < query.length) {
        if (query[i] === "'" && query[i + 1] === "'") {
          i += 2;
          continue;
        }
        if (query[i] === "'") {
          i += 1;
          break;
        }
        i += 1;
      }
      out += " '' ";
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

export function analyzeQuery(query: string): QueryAnalysis {
  const cleaned = stripSqlLiteralsAndComments(query ?? "");
  const upper = cleaned.toUpperCase();
  const hasWord = (word: RegExp) => word.test(upper);
  return {
    usesJoin: hasWord(/\bJOIN\b/),
    usesGroupBy: hasWord(/\bGROUP\s+BY\b/),
    usesHaving: hasWord(/\bHAVING\b/),
    usesWhere: hasWord(/\bWHERE\b/),
    usesOrderBy: hasWord(/\bORDER\s+BY\b/),
    usesSelectStar: hasWord(/\bSELECT\s+(?:DISTINCT\s+)?\*/),
  };
}

/** Creates the initial SQL lab state from a topic's initialLabConfig. No SQL runs here. */
export function createInitialSqlState(cfg: Record<string, unknown>): SqlLabState {
  const query = typeof cfg.query === "string"
    ? cfg.query.slice(0, 2000)
    : typeof cfg.initialQuery === "string"
      ? cfg.initialQuery.slice(0, 2000)
      : "";
  const analysis = analyzeQuery(query);
  return {
    query,
    resultRows: [],
    rowCount: 0,
    columns: [],
    error: null,
    queryCount: 0,
    ...analysis,
  };
}

/** Recomputes analysis flags and query text when the learner edits the SQL. */
export function applyQueryEdit(state: SqlLabState, query: string): SqlLabState {
  const nextQuery = query.slice(0, 2000);
  const analysis = analyzeQuery(nextQuery);
  return {
    ...state,
    query: nextQuery,
    ...analysis,
  };
}

/** Applies a worker execution result; increments queryCount only on execution. */
export function applyQueryResult(
  state: SqlLabState,
  result: { columns: string[]; rows: unknown[][]; error: string | null },
): SqlLabState {
  const analysis = analyzeQuery(state.query);
  return {
    ...state,
    ...analysis,
    resultRows: result.error ? [] : result.rows,
    rowCount: result.error ? 0 : result.rows.length,
    columns: result.error ? [] : result.columns,
    error: result.error,
    queryCount: state.queryCount + 1,
  };
}

function normalizeCell(value: unknown): string {
  if (value === null || value === undefined) return "null";
  if (typeof value === "number") {
    if (Number.isInteger(value)) return String(value);
    return String(Number(value.toFixed(6)));
  }
  return String(value).trim();
}

function rowKey(row: unknown[]): string {
  return JSON.stringify(row.map(normalizeCell));
}

function normalizeRows(rows: Array<Array<string | number>>): string[] {
  return rows.map((row) => rowKey(row as unknown[]));
}

/**
 * Compares actual rows against an expected fixture. Column count must match;
 * row order is compared only when the fixture declares orderMatters.
 */
export function resultMatchesExpected(
  topicId: string,
  actualColumns: string[],
  actualRows: unknown[][],
): boolean {
  const expected = expectedResultFor(topicId);
  if (!expected) return false;
  if (actualColumns.length !== expected.columns.length) return false;
  if (actualRows.length !== expected.rows.length) return false;
  const actual = actualRows.map((row) => rowKey(row));
  const wanted = normalizeRows(expected.rows);
  if (expected.orderMatters) {
    return actual.every((key, index) => key === wanted[index]);
  }
  const actualSorted = [...actual].sort();
  const wantedSorted = [...wanted].sort();
  return actualSorted.every((key, index) => key === wantedSorted[index]);
}

function parseColumnsArg(rawArg: string): string[] {
  return rawArg.split(",").map((part) => part.trim().toLowerCase()).filter(Boolean);
}

/** Deterministic SQL condition evaluator (eleven verbs); never executes SQL. */
export function evaluateSqlCondition(state: SqlLabState, condition: string, topicId: string): boolean {
  return evaluateConditionExpression(condition, (atom) => {
    const trimmed = atom.trim();
    if (!trimmed) return false;
    const colon = trimmed.indexOf(":");
    const kind = colon >= 0 ? trimmed.slice(0, colon).trim() : trimmed;
    const rawArg = colon >= 0 ? trimmed.slice(colon + 1).trim() : "";
    const analysis = analyzeQuery(state.query);
    switch (kind) {
      case "result_matches_expected":
        if (state.queryCount === 0 || state.error !== null || state.resultRows.length === 0) return false;
        return resultMatchesExpected(topicId, state.columns, state.resultRows);
      case "row_count_lte": {
        const limit = Number(rawArg);
        return state.error === null && Number.isFinite(limit) && state.rowCount <= limit;
      }
      case "columns_are": {
        const wanted = parseColumnsArg(rawArg);
        const actual = state.columns.map((column) => column.trim().toLowerCase());
        return wanted.length > 0 && wanted.length === actual.length && wanted.every((name, index) => name === actual[index]);
      }
      case "uses_join":
        return analysis.usesJoin;
      case "uses_group_by":
        return analysis.usesGroupBy;
      case "uses_having":
        return analysis.usesHaving;
      case "uses_where":
        return analysis.usesWhere;
      case "uses_order_by":
        return analysis.usesOrderBy;
      case "no_select_star":
        return !analysis.usesSelectStar;
      case "query_count_lte": {
        const limit = Number(rawArg);
        return Number.isFinite(limit) && state.queryCount <= limit;
      }
      case "error_is": {
        if (state.error === null || rawArg.length === 0) return false;
        const wanted = rawArg.toLowerCase();
        return state.error.toLowerCase().includes(wanted) || sqlErrorToken(state.error) === wanted;
      }
      default:
        return false;
    }
  });
}

export function describeSqlState(state: SqlLabState, topicId: string): string {
  const analysis = analyzeQuery(state.query);
  const flags = [
    analysis.usesJoin ? "JOIN" : null,
    analysis.usesGroupBy ? "GROUP BY" : null,
    analysis.usesHaving ? "HAVING" : null,
    analysis.usesWhere ? "WHERE" : null,
    analysis.usesOrderBy ? "ORDER BY" : null,
    analysis.usesSelectStar ? "SELECT *" : null,
  ].filter(Boolean);
  const resultPart = state.error
    ? `Error: ${state.error}`
    : state.queryCount === 0
      ? "No query run yet."
      : `${state.rowCount} row(s), columns [${state.columns.join(", ")}].`;
  const matchPart = state.queryCount > 0 && state.error === null
    ? ` Matches expected: ${resultMatchesExpected(topicId, state.columns, state.resultRows) ? "yes" : "no"}.`
    : "";
  return `SQL: ${flags.length > 0 ? flags.join(", ") : "no clause flags"}. ${resultPart}${matchPart} Queries run: ${state.queryCount}.`;
}
