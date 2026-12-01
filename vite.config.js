import { defineConfig } from "vite";

export default defineConfig(({ command }) => ({
  base: command === "build" ? "./" : "/",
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
