import { defineConfig } from "vite";

export default defineConfig(({ command }) => ({
  base: command === "build" ? "./" : "/",
  // Compile-time package target; consumed in src (see src/vite-env.d.ts).
  // dev/serve -> "dev"; build -> process.env.AD_PACKAGE ?? "zip".
  define: {
    __AD_PACKAGE__: JSON.stringify(command === "serve" ? "dev" : (process.env.AD_PACKAGE ?? "zip")),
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
  },
}));
