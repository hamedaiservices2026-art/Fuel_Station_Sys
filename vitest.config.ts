import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: ["packages/*", "apps/*", "supabase/tests", "supabase/functions/*"],
    passWithNoTests: true,
  },
});
