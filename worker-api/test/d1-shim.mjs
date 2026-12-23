// A D1-compatible wrapper over node:sqlite so the Worker's SQL runs for real in tests.
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

export function createD1() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(readFileSync(new URL("../src/schema.sql", import.meta.url), "utf8"));
  const statement = (sql, params = []) => ({
    bind: (...values) => statement(sql, values.map((value) => (value === undefined ? null : value))),
    first: async () => sqlite.prepare(sql).get(...params) ?? null,
    all: async () => ({ results: sqlite.prepare(sql).all(...params) }),
    syncRun: () => {
      const info = sqlite.prepare(sql).run(...params);
      return { success: true, meta: { changes: Number(info.changes) } };
    },
    run: async () => {
      const info = sqlite.prepare(sql).run(...params);
      return { success: true, meta: { changes: Number(info.changes) } };
    },
  });
  return { prepare: (sql) => statement(sql), sqlite, batch: async (statements) => {
    sqlite.exec("BEGIN");
    try { const result = statements.map(s => s.syncRun()); sqlite.exec("COMMIT"); return result; }
    catch (error) { sqlite.exec("ROLLBACK"); throw error; }
  } };
}
