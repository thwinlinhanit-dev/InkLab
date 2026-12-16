import { describe, it, expect } from "vitest";
import {
  analyzeQuery,
  applyQueryEdit,
  applyQueryResult,
  createInitialSqlState,
  evaluateSqlCondition,
  expectedResultFor,
  resultMatchesExpected,
} from "../../src/labs/sql-query/sql-logic.ts";
import { SQL_TABLES, sqlErrorToken } from "../../src/labs/sql-query/schema.ts";

describe("SQL query analysis", () => {
  it("detects join, group by, having, where, order by, and select star", () => {
    const analysis = analyzeQuery(
      "SELECT * FROM orders o JOIN customers c ON c.id = o.customer_id WHERE o.quantity > 1 GROUP BY c.city HAVING COUNT(*) > 0 ORDER BY c.name;",
    );
    expect(analysis).toEqual({
      usesJoin: true,
      usesGroupBy: true,
      usesHaving: true,
      usesWhere: true,
      usesOrderBy: true,
      usesSelectStar: true,
    });
    const simple = analyzeQuery("SELECT name, city FROM customers;");
    expect(simple).toEqual({
      usesJoin: false,
      usesGroupBy: false,
      usesHaving: false,
      usesWhere: false,
      usesOrderBy: false,
      usesSelectStar: false,
    });
  });

  it("ignores keywords inside string literals and comments", () => {
    const analysis = analyzeQuery(
      "SELECT name FROM customers -- WHERE city = 'Berlin' JOIN\nWHERE name = 'JOIN GROUP BY HAVING ORDER BY *';",
    );
    expect(analysis.usesWhere).toBe(true);
    expect(analysis.usesJoin).toBe(false);
    expect(analysis.usesGroupBy).toBe(false);
    expect(analysis.usesHaving).toBe(false);
    expect(analysis.usesOrderBy).toBe(false);
    expect(analysis.usesSelectStar).toBe(false);

    const block = analyzeQuery("SELECT name /* ORDER BY name */ FROM customers;");
    expect(block.usesOrderBy).toBe(false);
  });
});

describe("SQL result comparison", () => {
  it("matches identical rows regardless of order when expected order is not specified", () => {
    const expected = expectedResultFor("cs.sql.group_having");
    expect(expected?.orderMatters).toBe(false);
    expect(
      resultMatchesExpected(
        "cs.sql.group_having",
        ["category", "units"],
        [["stationery", 15], ["electronics", 4]],
      ),
    ).toBe(true);
    expect(
      resultMatchesExpected(
        "cs.sql.group_having",
        ["category", "units"],
        [["electronics", 4], ["stationery", 14]],
      ),
    ).toBe(false);
  });

  it("requires row order when the fixture declares it", () => {
    expect(
      resultMatchesExpected("cs.sql.filter_sort", ["name", "city"], [["Ada", "Berlin"], ["Cy", "Berlin"]]),
    ).toBe(true);
    expect(
      resultMatchesExpected("cs.sql.filter_sort", ["name", "city"], [["Cy", "Berlin"], ["Ada", "Berlin"]]),
    ).toBe(false);
    expect(
      resultMatchesExpected("cs.sql.filter_sort", ["name"], [["Ada", "Berlin"], ["Cy", "Berlin"]]),
    ).toBe(false);
  });

  it("compares columns case-insensitively with columns_are", () => {
    const state = {
      ...createInitialSqlState({ query: "SELECT name, city FROM customers;" }),
      columns: ["name", "city"],
      resultRows: [["Ada", "Berlin"]],
      rowCount: 1,
      queryCount: 1,
    };
    expect(evaluateSqlCondition(state, "columns_are:name,city", "cs.sql.filter_sort")).toBe(true);
    expect(evaluateSqlCondition(state, "columns_are:NAME, CITY", "cs.sql.filter_sort")).toBe(true);
    expect(evaluateSqlCondition(state, "columns_are:name", "cs.sql.filter_sort")).toBe(false);
  });
});

describe("SQL verbs and state lifecycle", () => {
  function ranState(topicId: string, query: string, columns: string[], rows: unknown[][]): ReturnType<typeof createInitialSqlState> {
    const initial = applyQueryEdit(createInitialSqlState({}), query);
    return applyQueryResult(initial, { columns, rows, error: null });
  }

  it("initializes starter query without executing it", () => {
    const initial = createInitialSqlState({ initialQuery: "SELECT * FROM customers;" });
    expect(initial.query).toBe("SELECT * FROM customers;");
    expect(initial.queryCount).toBe(0);
    expect(initial.resultRows).toEqual([]);
    expect(initial.usesSelectStar).toBe(true);
    expect(evaluateSqlCondition(initial, "result_matches_expected", "cs.sql.filter_sort")).toBe(false);
  });

  it("covers every verb with true and false vectors", () => {
    const filter = ranState(
      "cs.sql.filter_sort",
      "SELECT name, city FROM customers WHERE city = 'Berlin' ORDER BY name;",
      ["name", "city"],
      [["Ada", "Berlin"], ["Cy", "Berlin"]],
    );
    expect(filter.queryCount).toBe(1);
    expect(evaluateSqlCondition(filter, "result_matches_expected", "cs.sql.filter_sort")).toBe(true);
    expect(evaluateSqlCondition(filter, "row_count_lte:2", "cs.sql.filter_sort")).toBe(true);
    expect(evaluateSqlCondition(filter, "row_count_lte:1", "cs.sql.filter_sort")).toBe(false);
    expect(evaluateSqlCondition(filter, "uses_where", "cs.sql.filter_sort")).toBe(true);
    expect(evaluateSqlCondition(filter, "uses_order_by", "cs.sql.filter_sort")).toBe(true);
    expect(evaluateSqlCondition(filter, "no_select_star", "cs.sql.filter_sort")).toBe(true);
    expect(evaluateSqlCondition(filter, "uses_join", "cs.sql.filter_sort")).toBe(false);
    expect(evaluateSqlCondition(filter, "query_count_lte:1", "cs.sql.filter_sort")).toBe(true);
    expect(evaluateSqlCondition(filter, "query_count_lte:0", "cs.sql.filter_sort")).toBe(false);
    expect(evaluateSqlCondition(filter, "error_is:syntax", "cs.sql.filter_sort")).toBe(false);

    const grouped = ranState(
      "cs.sql.group_having",
      "SELECT category, SUM(quantity) AS units FROM orders o JOIN products p ON p.id = o.product_id GROUP BY category HAVING SUM(quantity) >= 3;",
      ["category", "units"],
      [["electronics", 4], ["stationery", 15]],
    );
    expect(evaluateSqlCondition(grouped, "uses_join", "cs.sql.group_having")).toBe(true);
    expect(evaluateSqlCondition(grouped, "uses_group_by", "cs.sql.group_having")).toBe(true);
    expect(evaluateSqlCondition(grouped, "uses_having", "cs.sql.group_having")).toBe(true);
    expect(evaluateSqlCondition(grouped, "result_matches_expected", "cs.sql.group_having")).toBe(true);

    const err = applyQueryResult(
      applyQueryEdit(createInitialSqlState({}), "SELECT * FROM missing_table;"),
      { columns: [], rows: [], error: "no such table: missing_table" },
    );
    expect(err.queryCount).toBe(1);
    expect(err.error).toBe("no such table: missing_table");
    expect(evaluateSqlCondition(err, "error_is:no such table", "cs.sql.filter_sort")).toBe(true);
    expect(evaluateSqlCondition(err, "error_is:too_long", "cs.sql.filter_sort")).toBe(false);
    expect(evaluateSqlCondition(err, "result_matches_expected", "cs.sql.filter_sort")).toBe(false);
  });

  it("does not count edits as executions", () => {
    let state = createInitialSqlState({ initialQuery: "SELECT * FROM customers;" });
    state = applyQueryEdit(state, "SELECT name FROM customers WHERE city = 'Berlin';");
    expect(state.queryCount).toBe(0);
    expect(evaluateSqlCondition(state, "result_matches_expected", "cs.sql.filter_sort")).toBe(false);
    state = applyQueryResult(state, { columns: ["name"], rows: [["Ada"], ["Cy"]], error: null });
    expect(state.queryCount).toBe(1);
    state = applyQueryEdit(state, "SELECT name FROM customers;");
    expect(state.queryCount).toBe(1);
    expect(state.usesWhere).toBe(false);
  });

  it("maps error messages to stable tokens", () => {
    expect(sqlErrorToken("Query is too long (max 2000 characters).")).toBe("too_long");
    expect(sqlErrorToken("Only one statement is allowed per query.")).toBe("multiple_statements");
    expect(sqlErrorToken("Only SELECT or WITH statements are allowed.")).toBe("not_select");
    expect(sqlErrorToken("near \"FROM\": syntax error")).toBe("syntax");
  });

  it("exposes deterministic schema seed rows", () => {
    expect(SQL_TABLES.map((table) => table.name)).toEqual(["customers", "products", "orders"]);
    expect(SQL_TABLES.find((table) => table.name === "customers")?.rows).toHaveLength(4);
    expect(SQL_TABLES.find((table) => table.name === "products")?.rows).toHaveLength(4);
    expect(SQL_TABLES.find((table) => table.name === "orders")?.rows).toHaveLength(5);
  });
});
