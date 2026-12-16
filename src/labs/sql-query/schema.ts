/**
 * Fixed in-memory SQLite schema and deterministic seed rows for the SQL Query
 * Lab. This module is pure data and safe to import from tests and UI code;
 * sql.js / WASM is loaded only inside the worker.
 */

export const SQL_SCHEMA_SQL = `
CREATE TABLE customers (id INTEGER PRIMARY KEY, name TEXT, city TEXT);
CREATE TABLE products  (id INTEGER PRIMARY KEY, name TEXT, category TEXT, price REAL);
CREATE TABLE orders    (id INTEGER PRIMARY KEY, customer_id INTEGER, product_id INTEGER, quantity INTEGER, order_date TEXT);
`;

export interface SqlTableInfo {
  name: string;
  columns: Array<{ name: string; type: string }>;
  rows: Array<Array<string | number>>;
}

export const SQL_TABLES: readonly SqlTableInfo[] = [
  {
    name: "customers",
    columns: [
      { name: "id", type: "INTEGER" },
      { name: "name", type: "TEXT" },
      { name: "city", type: "TEXT" },
    ],
    rows: [
      [1, "Ada", "Berlin"],
      [2, "Ben", "Paris"],
      [3, "Cy", "Berlin"],
      [4, "Di", "Rome"],
    ],
  },
  {
    name: "products",
    columns: [
      { name: "id", type: "INTEGER" },
      { name: "name", type: "TEXT" },
      { name: "category", type: "TEXT" },
      { name: "price", type: "REAL" },
    ],
    rows: [
      [1, "Keyboard", "electronics", 80],
      [2, "Mouse", "electronics", 25],
      [3, "Notebook", "stationery", 5],
      [4, "Pen", "stationery", 2],
    ],
  },
  {
    name: "orders",
    columns: [
      { name: "id", type: "INTEGER" },
      { name: "customer_id", type: "INTEGER" },
      { name: "product_id", type: "INTEGER" },
      { name: "quantity", type: "INTEGER" },
      { name: "order_date", type: "TEXT" },
    ],
    rows: [
      [1, 1, 1, 2, "2026-01-05"],
      [2, 1, 3, 5, "2026-01-06"],
      [3, 2, 2, 1, "2026-01-07"],
      [4, 3, 4, 10, "2026-01-08"],
      [5, 3, 1, 1, "2026-01-09"],
    ],
  },
];

export const SQL_SEED_STATEMENTS: readonly string[] = SQL_TABLES.flatMap((table) => {
  const columns = table.columns.map((column) => `${column.name} ${column.type}`).join(", ");
  const inserts = table.rows
    .map((row) => {
      const values = row
        .map((value) => (typeof value === "number" ? String(value) : `'${String(value).replace(/'/g, "''")}'`))
        .join(", ");
      return `INSERT INTO ${table.name} (${table.columns.map((column) => column.name).join(", ")}) VALUES (${values});`;
    })
    .join("\n");
  return [`CREATE TABLE ${table.name} (${columns});`, inserts];
});

export const SQL_LIMITS = {
  maxQueryChars: 2000,
  maxRows: 500,
  maxColumns: 20,
  watchdogMs: 3000,
} as const;

/** Structured error token helper shared by the worker and the condition evaluator. */
export function sqlErrorToken(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes("too long")) return "too_long";
  if (lower.includes("one statement")) return "multiple_statements";
  if (lower.includes("only select") || lower.includes("select or with")) return "not_select";
  if (lower.includes("database is locked")) return "busy";
  return "syntax";
}
