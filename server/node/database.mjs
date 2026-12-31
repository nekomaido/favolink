import { DatabaseSync } from "node:sqlite";
import { readFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

// Synchronous statements keep each D1-style batch in one SQLite transaction.
export function openLibrary(directory) {
  mkdirSync(directory, { recursive: true });
  const db = new DatabaseSync(join(directory, "favolink.sqlite"));
  db.exec(
    "PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;",
  );
  db.exec(readFileSync("schema.sql", "utf8"));

  function prepare(sql, params = []) {
    const stmt = db.prepare(sql);
    return {
      bind: (...values) => prepare(sql, values),
      async first(column) {
        const row = stmt.get(...params);
        return (column ? row?.[column] : row) ?? null;
      },
      async raw() {
        stmt.setReturnArrays(true);
        return stmt.all(...params);
      },
      async run() {
        return { meta: stmt.run(...params) };
      },
      async all() {
        return this.execute();
      },
      execute() {
        return { results: stmt.all(...params) };
      },
    };
  }
  return {
    prepare,
    async batch(statements) {
      db.exec("BEGIN");
      try {
        const results = statements.map((statement) => statement.execute());
        db.exec("COMMIT");
        return results;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
    close: () => db.close(),
  };
}
