import Database from "better-sqlite3";
import { pathToFileURL } from "node:url";

export function setSqliteWal(databasePath: string): void {
  const database = new Database(databasePath);

  try {
    const journalMode = database.pragma("journal_mode = WAL", {
      simple: true,
    });

    if (journalMode !== "wal") {
      throw new Error(
        `Could not enable SQLite WAL mode for ${databasePath}; current mode is ${journalMode}.`
      );
    }
  } finally {
    database.close();
  }
}

// tsx /app/scripts/set-sqlite-wal.ts /app/prisma/data/vvh.db
// [0]    [1]                           [2]
//  if statement converts standard file path from command line into 
// a standardize file:// URL string so it can be accurately compared
// to import.meta.url across any OS                       
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const databasePath = process.argv[2];
  if (!databasePath) {
    throw new Error("Usage: set-sqlite-wal.ts <database-path>");
  }

  setSqliteWal(databasePath);
}
