import { defineConfig } from "vite";

// Relative base so the same build works on Vercel, itch.io (served from a sub-path) and file servers.
export default defineConfig({
  base: "./",
  publicDir: false,
  server: { port: 5173, host: true },
  preview: { port: 4173, host: true },
  build: {
    target: "es2022",
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 2000,
  },
});
