import { mkdtempSync, rmSync } from "node:fs";
import Database from "better-sqlite3";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { setSqliteWal } from "../../scripts/set-sqlite-wal";

const temporaryDirectories: string[] = [];

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

function createTemporaryDatabasePath(): string {
  const directory = mkdtempSync(path.join(os.tmpdir(), "vvh-sqlite-wal-"));
  temporaryDirectories.push(directory);
  return path.join(directory, "test.db");
}

describe("SQLite WAL setup", () => {
  it("enables WAL for a fresh database", () => {
    const databasePath = createTemporaryDatabasePath();

    setSqliteWal(databasePath);

    const database = new Database(databasePath);
    expect(database.pragma("journal_mode", { simple: true })).toBe("wal");
    database.close();
  });

  it("enables WAL for an existing database without changing its schema", () => {
    const databasePath = createTemporaryDatabasePath();
    const existingDatabase = new Database(databasePath);
    existingDatabase.exec("CREATE TABLE sample (value TEXT NOT NULL)");
    existingDatabase.close();

    setSqliteWal(databasePath);

    const database = new Database(databasePath);
    expect(database.pragma("journal_mode", { simple: true })).toBe("wal");
    expect(database.prepare("SELECT name FROM sqlite_master WHERE name = ?").get("sample")).toBeDefined();
    database.close();
  });
});
