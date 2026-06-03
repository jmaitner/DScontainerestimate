import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// base: "./" keeps asset paths relative so the built site works on GitHub Pages,
// Cloudflare Pages, or just opened from a folder.
export default defineConfig({
  plugins: [react()],
  base: "./",
  server: { port: 5180, strictPort: true },
});
