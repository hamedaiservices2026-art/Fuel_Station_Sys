import { defineProject } from "vitest/config";

export default defineProject({
  test: {
    name: "db",
    include: ["*.test.ts"],
    testTimeout: 30_000,
    hookTimeout: 60_000,
    fileParallelism: false,
  },
});
