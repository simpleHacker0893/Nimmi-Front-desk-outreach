import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import base from "../../vitest.config";

// Live checks against the seeded Neon database: `npx vitest run -c scripts/live/vitest.config.ts`.
// Not part of `npm test`. Writes AccessLog rows as the fake actor "user_livecheck".
export default defineConfig({
  root: fileURLToPath(new URL("../../", import.meta.url)),
  resolve: base.resolve,
  test: { environment: "node", include: ["scripts/live/**/*.check.ts"], testTimeout: 30_000 },
});
