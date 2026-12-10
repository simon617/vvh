# SQLite WAL Setup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Enable WAL for fresh and existing SQLite databases and make production volume backups safe with a brief app stop.

**Architecture:** Use the existing `better-sqlite3` dependency from the container entrypoint to set the persistent journal mode on every startup, after schema creation when the database is new. Stop a running app during file-level backup and restart it through an exit trap.

**Tech Stack:** Node.js, TypeScript, better-sqlite3, POSIX shell, Vitest.

**Spec:** [2026-12-09-sqlite-wal-design.md](../specs/2026-12-09-sqlite-wal-design.md)

## Global Constraints

- The SQLite database file is `/app/prisma/data/vvh.db`.
- Do not add a dependency; use `better-sqlite3` already installed through `@prisma/adapter-better-sqlite3`.
- Existing database files must not be reinitialized or reseeded.
- Backups must only stop the app when it was running and must restart it after both successful and failed backups.
- Do not modify `deploy.sh` or claim WAL enables concurrent SQLite writers.

## Review Focus

- Existing volumes must switch to WAL without `prisma db push` or seeding; test the helper against an existing database.
- Fresh volumes must set WAL after schema creation and before seed execution; verify the entrypoint command ordering.
- A previously stopped app must remain stopped after backup; exercise the script with a mocked Docker CLI.
- A running app must restart after a successful archive; exercise the mocked backup path.
- A backup failure must remain a failure and still restart an app that the script stopped; exercise the mocked failure path.

---

### Task 1: Enable WAL during database initialization

**Files:**
- Create: `scripts/set-sqlite-wal.ts`
- Create: `src/lib/sqlite-wal.test.ts`
- Modify: `docker-entrypoint.sh`
- Modify: `docs/docker-command.md`
- Modify: `DEPLOYMENT.md`

**Interfaces:**
- Produces `setSqliteWal(databasePath: string): void`, which opens the SQLite file, sets `PRAGMA journal_mode=WAL`, and closes the handle.
- The entrypoint invokes the helper on every startup; for a missing database it does so after `prisma db push` and before seeding.

- [ ] **Step 1: Add focused WAL behavior tests**

Test a fresh database and an existing database using `better-sqlite3`; assert `PRAGMA journal_mode` returns `"wal"` after calling `setSqliteWal`.

- [ ] **Step 2: Run the focused tests and verify they fail**

Run: `npm test -- src/lib/sqlite-wal.test.ts`
Expected: FAIL because the helper is not yet implemented.

- [ ] **Step 3: Implement and wire the helper**

Implement `setSqliteWal(databasePath: string): void` in `scripts/set-sqlite-wal.ts`; make the script executable through the installed `tsx` binary. Update `docker-entrypoint.sh` to call it on both first-run and existing-database paths, after `prisma db push` and before seeding on first run. Update the Docker command and deployment notes to describe the behavior.

- [ ] **Step 4: Verify WAL behavior and shell syntax**

Run: `npm test -- src/lib/sqlite-wal.test.ts`
Expected: PASS for fresh and existing databases.

Run: `bash -n docker-entrypoint.sh`
Expected: exit code 0.

### Task 2: Make production backups WAL-safe

**Files:**
- Modify: `scripts/backup-prod.sh`
- Modify: `DEPLOYMENT.md`

**Interfaces:**
- `backup-prod.sh` retains its existing archive and retention behavior; it stops and restarts the `vvh-app` container only when it was running at backup start.

- [ ] **Step 1: Update backup lifecycle handling**

Before archiving, detect whether `vvh-app` is running and stop it gracefully (`docker stop --time 30`) only if it was. Register an exit trap to restart it only when this script stopped it. Keep archive failures visible and preserve a non-zero exit status; if restart fails, report it and return failure. Update the script comment and deployment backup instructions to document the short interruption and restart guarantee.

- [ ] **Step 2: Verify failure and state handling**

Run: `bash -n scripts/backup-prod.sh`
Expected: exit code 0.

Exercise the script with a mocked Docker CLI for three cases: initially stopped (no start call), initially running and successful archive (stop then start), and initially running with archive failure (script fails but still starts the container).

- [ ] **Step 3: Run the focused project checks**

Run: `npm test -- src/lib/sqlite-wal.test.ts`
Expected: PASS.

Run: `npm run typecheck`
Expected: exit code 0.
