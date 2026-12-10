# SQLite WAL Setup Design

## Intent

Enable SQLite write-ahead logging to improve database performance and reader/writer coexistence for both fresh and existing installations.

## Goals and non-goals

- Enable WAL for a new database after schema creation and before seeding.
- Enable WAL for an existing database on its next container startup without rebuilding or reseeding it.
- Keep backups consistent by stopping a running app while its SQLite volume is archived, then restart it even if the backup fails.
- Do not add a SQLite CLI or other dependency; `better-sqlite3` is already installed through the Prisma adapter.
- Do not change the deployment orchestrator or promise multiple concurrent SQLite writers.

## Approaches

- Set WAL from the container entrypoint using the existing `better-sqlite3` driver. This covers new and existing databases at their actual initialization boundary without adding dependencies. **Selected.**
- Install a SQLite CLI and invoke it from the entrypoint. This adds an unnecessary runtime dependency.
- Set WAL in application startup. This couples database setup to app initialization and does not belong in the existing one-time schema bootstrap path.

For backups, use SQLite's online backup API (no downtime) or stop the app and archive the volume (simpler, brief interruption). The stop-and-archive option is selected; the backup script must restart the app if it was running before, including on backup failure.

## Constraints and remaining calls

The database is `/app/prisma/data/vvh.db`; the entrypoint owns first-run schema and seed setup, while `deploy.sh` only orchestrates deployment. Use the existing driver and POSIX shell patterns. The implementer may choose the smallest testable helper shape and how the backup trap is structured, while preserving the behaviors above.
