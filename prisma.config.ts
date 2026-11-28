import "dotenv/config";
import { defineConfig, env } from "prisma/config";

// Migrations use the direct (unpooled) Neon connection; the app uses the pooled one (lib/db.ts).
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations", seed: "tsx scripts/seed.ts" },
  datasource: { url: env("DATABASE_URL_UNPOOLED") },
});
