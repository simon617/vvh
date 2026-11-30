import path from "node:path";

function resolveSqliteFilePath(databaseUrl: string): string {
  if (!databaseUrl.startsWith("file:")) {
    throw new Error("DATABASE_URL must use a file: URL for SQLite.");
  }

  const filePath = databaseUrl.slice("file:".length);
  if (path.isAbsolute(filePath)) return filePath;

  return path.resolve(process.cwd(), "prisma", filePath);
}

export function resolveSqliteAdapterUrl(databaseUrl: string): string {
  return `file:${resolveSqliteFilePath(databaseUrl)}`;
}

export function resolveSqliteCliUrl(databaseUrl: string): string {
  const filePath = resolveSqliteFilePath(databaseUrl);
  const relativePath = path.relative(process.cwd(), filePath).split(path.sep).join("/");
  return `file:./${relativePath}`;
}
