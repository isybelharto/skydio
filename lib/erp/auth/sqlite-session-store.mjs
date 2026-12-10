import { DatabaseSync } from "node:sqlite";
import { createSessionStore } from "./memory-session-store.mjs";

export function createSqliteSessionStore(path) {
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA busy_timeout = 5000;
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS erp_sessions (
      hash TEXT PRIMARY KEY,
      record TEXT NOT NULL
    ) STRICT;
  `);

  const find = db.prepare("SELECT record FROM erp_sessions WHERE hash = ?");
  const save = db.prepare("INSERT INTO erp_sessions VALUES (?, ?) ON CONFLICT(hash) DO UPDATE SET record = excluded.record");
  const remove = db.prepare("DELETE FROM erp_sessions WHERE hash = ?");
  const all = db.prepare("SELECT hash, record FROM erp_sessions");
  const records = {
    get: hash => JSON.parse(find.get(hash)?.record ?? "null"),
    has: hash => Boolean(find.get(hash)),
    set: (hash, record) => save.run(hash, JSON.stringify(record)),
    delete: hash => remove.run(hash),
    values: () => all.all().map(row => JSON.parse(row.record)),
    [Symbol.iterator]: function* () {
      for (const row of all.all()) yield [row.hash, JSON.parse(row.record)];
    }
  };

  const store = createSessionStore(records, operation => {
    db.exec("BEGIN IMMEDIATE");
    try {
      const value = operation();
      db.exec("COMMIT");
      return value;
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  });
  return { ...store, close: () => db.close() };
}
