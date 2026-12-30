import { defineConfig } from "vite";

export default defineConfig({
  // Relative locally; GitHub Pages project site is /Atlas-Drift/.
  base: process.env.GITHUB_PAGES === "1" ? "/Atlas-Drift/" : "./",
  server: {
    host: "127.0.0.1",
    port: 4173,
    strictPort: true,
  },
  preview: {
    host: "127.0.0.1",
    port: 4173,
    strictPort: true,
  },
  build: {
    target: "es2022",
    sourcemap: false,
    chunkSizeWarningLimit: 1600,
  },
  // The workers load the map of time zones only once they need it.
  worker: { format: "es" },
  optimizeDeps: {
    include: ["three"],
  },
});
