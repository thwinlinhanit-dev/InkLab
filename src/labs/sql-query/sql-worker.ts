/// <reference lib="webworker" />

/**
 * SQL Query Lab worker. This is the ONLY module that imports sql.js.
 * Security contract (Appendix H):
 *  - Fixed in-memory SQLite database built from schema.ts; no file/network.
 *  - One SELECT/WITH statement only; forbidden keywords rejected.
 *  - Query ≤ 2000 chars; results capped at 500 rows and 20 columns.
 *  - Errors are structured strings; a 3s watchdog rejects runaway queries.
 */
import initSqlJs, { type Database } from "sql.js";
import sqlWasmUrl from "sql.js/dist/sql-wasm.wasm?url";
import { SQL_LIMITS, SQL_SCHEMA_SQL, SQL_SEED_STATEMENTS } from "./schema.ts";

export interface SqlWorkerRequest {
  query: string;
}

export interface SqlWorkerResponse {
  columns: string[];
  rows: unknown[][];
  error: string | null;
}

const FORBIDDEN_KEYWORDS = [
  "INSERT",
  "UPDATE",
  "DELETE",
  "CREATE",
  "DROP",
  "ALTER",
  "PRAGMA",
  "ATTACH",
  "DETACH",
  "VACUUM",
  "LOAD_EXTENSION",
];

let dbPromise: Promise<Database> | null = null;

function stripLiteralsAndComments(query: string): string {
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

/** Validates the query before it is handed to SQLite. Exported for tests. */
export function validateSqlQuery(query: string): string | null {
  const trimmed = query.trim();
  if (!trimmed) return "Query is empty.";
  if (trimmed.length > SQL_LIMITS.maxQueryChars) {
    return `Query is too long (max ${SQL_LIMITS.maxQueryChars} characters).`;
  }
  const cleaned = stripLiteralsAndComments(trimmed).trim();
  if (!cleaned) return "Query is empty.";
  // Exactly one statement: no semicolon followed by non-whitespace.
  const semicolonIndex = cleaned.indexOf(";");
  if (semicolonIndex >= 0) {
    const after = cleaned.slice(semicolonIndex + 1).trim();
    if (after.length > 0) return "Only one statement is allowed per query.";
    const before = cleaned.slice(0, semicolonIndex).trim();
    if (!before) return "Query is empty.";
  }
  const firstToken = cleaned.replace(/;$/, "").trim().split(/\s+/)[0]?.toUpperCase() ?? "";
  if (firstToken !== "SELECT" && firstToken !== "WITH") {
    return "Only SELECT or WITH statements are allowed.";
  }
  const body = cleaned.toUpperCase();
  for (const keyword of FORBIDDEN_KEYWORDS) {
    if (new RegExp(`\\b${keyword}\\b`).test(body)) {
      return `Keyword ${keyword} is not allowed in the SQL lab.`;
    }
  }
  return null;
}

async function getDatabase(): Promise<Database> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const SQL = await initSqlJs({ locateFile: () => sqlWasmUrl });
      const db = new SQL.Database();
      db.run(SQL_SCHEMA_SQL);
      for (const statement of SQL_SEED_STATEMENTS) db.run(statement);
      return db;
    })();
  }
  return dbPromise;
}

function normalizeCell(value: unknown): unknown {
  if (value instanceof Uint8Array) return "[blob]";
  if (typeof value === "boolean" || typeof value === "string" || typeof value === "number" || value === null) {
    return value;
  }
  return String(value);
}

export function executeSqlQuery(query: string): Promise<SqlWorkerResponse> {
  const validationError = validateSqlQuery(query);
  if (validationError) {
    return Promise.resolve({ columns: [], rows: [], error: validationError });
  }
  return withTimeout(
    (async () => {
      try {
        const db = await getDatabase();
        const stmt = db.prepare(query);
        const columns: string[] = [];
        const rows: unknown[][] = [];
        try {
          stmt.step();
          const columnNames = stmt.getColumnNames();
          columns.push(...columnNames.slice(0, SQL_LIMITS.maxColumns));
          let truncated = false;
          while (stmt.step()) {
            const row = stmt.get().map(normalizeCell);
            rows.push(row.slice(0, SQL_LIMITS.maxColumns));
            if (rows.length >= SQL_LIMITS.maxRows) {
              truncated = true;
              break;
            }
          }
          if (rows.length === 0 && columns.length === 0) {
            const names = stmt.getColumnNames();
            columns.push(...names.slice(0, SQL_LIMITS.maxColumns));
          }
          if (truncated) {
            return { columns, rows, error: `Result truncated to ${SQL_LIMITS.maxRows} rows.` };
          }
          return { columns, rows, error: null };
        } finally {
          stmt.free();
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : "SQL error";
        return { columns: [], rows: [], error: message.slice(0, 300) };
      }
    })(),
    SQL_LIMITS.watchdogMs,
  );
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve({ columns: [], rows: [], error: "Query took too long and was stopped." } as unknown as T);
      }
    }, ms);
    promise.then(
      (value) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(value);
        }
      },
      (error) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve({ columns: [], rows: [], error: error instanceof Error ? error.message : "SQL error" } as unknown as T);
        }
      },
    );
  });
}

const workerScope = self as unknown as {
  onmessage: ((event: MessageEvent<SqlWorkerRequest>) => void) | null;
  postMessage: (message: SqlWorkerResponse) => void;
};

workerScope.onmessage = async (event: MessageEvent<SqlWorkerRequest>) => {
  const query = typeof event.data?.query === "string" ? event.data.query : "";
  const response = await executeSqlQuery(query);
  workerScope.postMessage(response);
};
