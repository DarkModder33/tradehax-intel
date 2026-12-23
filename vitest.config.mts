import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "worker/src/**/*.test.ts", "worker-api/test/**/*.test.mjs", "worker-cron/test.mjs"],
  },
});
