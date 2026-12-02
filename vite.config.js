import { defineConfig } from "vite";

export default defineConfig(({ command }) => ({
  base: command === "build" ? "./" : "/",
  // Compile-time package target; consumed in src (see src/vite-env.d.ts).
  // dev/serve -> "dev"; build -> process.env.AD_PACKAGE ?? "zip".
  define: {
    __AD_PACKAGE__: JSON.stringify(command === "serve" ? "dev" : (process.env.AD_PACKAGE ?? "zip")),
    // Compile-time ad network; consumed in src/ad/bridge.ts (see src/vite-env.d.ts).
    // serve -> "preview"; build -> process.env.VITE_AD_NETWORK ?? "preview".
    // A literal define lets Rollup tree-shake unused network adapters per build.
    __AD_NETWORK__: JSON.stringify(
      command === "serve" ? "preview" : (process.env.VITE_AD_NETWORK ?? "preview"),
    ),
  },
  server: {
    host: "127.0.0.1",
    port: Number(process.env.PORT) || 4173,
    strictPort: false,
    hmr: { overlay: false },
    watch: { ignored: ["**/.versions/**"] },
  },
  build: {
    target: ["es2020", "safari14"],
    cssTarget: "safari14",
    sourcemap: false,
    // Don't wipe `dist/ad` (network packages from `build-ad.mjs`); `npm run build`
    // only rewrites `dist/index.html` + `dist/assets`, leaving `dist/ad` for
    // `npm run audit:ad`.
    emptyOutDir: false,
  },
}));
