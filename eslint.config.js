import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["**/node_modules/**", "**/dist/**", "**/coverage/**"] },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    // The Expo app's jest files are CommonJS, as jest-expo expects.
    files: ["apps/mobile/*.js"],
    languageOptions: {
      sourceType: "commonjs",
      globals: { module: "readonly", require: "readonly", jest: "readonly" },
    },
    rules: { "@typescript-eslint/no-require-imports": "off" },
  },
  { ignores: ["apps/mobile/.expo/**", "apps/mobile/android/**", "apps/mobile/ios/**"] },
);
