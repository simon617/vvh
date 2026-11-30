import "dotenv/config";
import { defineConfig, env } from "prisma/config";
import { resolveSqliteCliUrl } from "./src/lib/prisma-url";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: resolveSqliteCliUrl(env("DATABASE_URL")),
  },
});
