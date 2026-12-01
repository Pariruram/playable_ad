import js from "@eslint/js";
import tseslint from "typescript-eslint";

const tsFiles = ["src/**/*.ts", "tests/**/*.ts", "*.config.ts", "scripts/**/*.mjs"];

export default tseslint.config(
  {
    ignores: [
      "node_modules/**",
      "dist/**",
      "core/**",
      "dirt/**",
      "legacy/**",
      ".versions/**",
      "art/**",
      "public/**",
      "docs/**",
      "tasks/**",
    ],
  },
  {
    files: tsFiles,
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "module",
    },
    rules: {
      "no-console": ["warn", { allow: ["warn", "error"] }],
      "@typescript-eslint/no-explicit-any": "warn",
      "@typescript-eslint/consistent-type-imports": "error",
    },
  },
);
