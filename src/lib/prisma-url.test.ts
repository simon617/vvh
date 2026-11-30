import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  resolveSqliteAdapterUrl,
  resolveSqliteCliUrl,
} from "./prisma-url";

describe("SQLite database URL resolution", () => {
  it("resolves adapter paths from the schema directory", () => {
    expect(resolveSqliteAdapterUrl("file:./data/vvh.db")).toBe(
      `file:${path.resolve(process.cwd(), "prisma", "data", "vvh.db")}`
    );
  });

  it("resolves Prisma CLI paths from the project root without changing the target", () => {
    expect(resolveSqliteCliUrl("file:./data/vvh.db")).toBe(
      "file:./prisma/data/vvh.db"
    );
  });

  it("preserves absolute SQLite paths", () => {
    const absolutePath = path.resolve("custom", "vvh.db");

    expect(resolveSqliteAdapterUrl(`file:${absolutePath}`)).toBe(
      `file:${absolutePath}`
    );
    expect(resolveSqliteCliUrl(`file:${absolutePath}`)).toBe(
      `file:./${path.relative(process.cwd(), absolutePath).split(path.sep).join("/")}`
    );
  });

  it("rejects non-SQLite database URLs", () => {
    expect(() => resolveSqliteAdapterUrl("postgresql://localhost/db")).toThrow(
      "DATABASE_URL must use a file: URL for SQLite."
    );
  });
});
