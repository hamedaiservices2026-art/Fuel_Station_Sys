import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// base "./" lets the built app run from any folder, including a static demo host.
export default defineConfig({
  base: "./",
  plugins: [react()],
  test: {
    name: "web",
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}"],
    setupFiles: ["src/test-setup.ts"],
  },
});
