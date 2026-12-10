// Bundles the Command gateway into one ES module for Supabase Edge Functions. The domain and
// contracts packages use extensionless and folder imports, which Deno resolves only with sloppy
// imports, so the deploy ships this bundle (config.toml entrypoint) instead of the sources.
// zod is bundled in; pg stays an npm: import that the Edge runtime installs.
import { join } from "node:path";
import { build } from "esbuild";

await build({
  entryPoints: [join(import.meta.dirname, "index.ts")],
  outfile: join(import.meta.dirname, "dist", "index.js"),
  bundle: true,
  format: "esm",
  platform: "neutral",
  target: "es2022",
  mainFields: ["module", "main"],
  plugins: [
    {
      name: "npm-pg",
      setup(b) {
        b.onResolve({ filter: /^pg$/ }, () => ({ path: "npm:pg@^8.16.0", external: true }));
      },
    },
  ],
  logLevel: "info",
});
