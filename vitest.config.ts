import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts", "tests/server/**/*.test.ts", "scripts/**/*.test.ts"],
    // A far-off zone, so a rule that uses the computer's own time zone fails.
    env: { TZ: "Pacific/Kiritimati" },
    testTimeout: 20_000,
    hookTimeout: 30_000,
    // Each server test file opens its own PostgreSQL databases and pools. Running one file at a
    // time keeps the shared preview database under its connection limit.
    fileParallelism: false,
  },
});
