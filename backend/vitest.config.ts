import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // The database tests share one development database and the same seeded
    // accounts, so they run one file at a time. Unit tests stay parallel.
    fileParallelism: !process.env.AUTHZ_MATRIX,
  },
});