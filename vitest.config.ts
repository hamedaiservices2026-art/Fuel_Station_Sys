import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: ["packages/*", "supabase/tests", "supabase/functions/*"],
    passWithNoTests: true,
  },
});
