import { defineConfig } from "vitest/config";

export default defineConfig({
  // Match vite.config.js: compile-time package target; unit tests exercise the dev branch.
  define: {
    __AD_PACKAGE__: JSON.stringify("dev"),
    // Compile-time ad network; unit tests exercise the preview adapter selection.
    __AD_NETWORK__: JSON.stringify("preview"),
  },
  test: {
    include: ["tests/unit/**/*.test.ts"],
    environment: "node",
    passWithNoTests: true,
  },
});
