import { defineConfig } from "vite";

// A relative base, so the same build runs from GitHub Pages' /little-forest/ sub-path and from anywhere else.
export default defineConfig({
  base: "./",
  // three.js is one chunk of about 190 KB gzipped (the research pass's figure); the game is built around it.
  build: { chunkSizeWarningLimit: 800 },
});
