import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// scripts/dev.sh sets this to the private Tailscale name. Vite refuses names it doesn't know.
const previewHost = process.env["PREVIEW_HOST"];

export default defineConfig({
  root: "src/web",
  plugins: [react()],
  build: { outDir: "../../dist/web", emptyOutDir: true },
  server: {
    host: "127.0.0.1",
    port: 4310,
    strictPort: true,
    allowedHosts: previewHost ? [previewHost] : [],
    proxy: { "/api": "http://127.0.0.1:4311" },
  },
  // scripts/dev.sh --built serves the built screens, so the service worker and manifest work.
  preview: {
    host: "127.0.0.1",
    port: 4310,
    strictPort: true,
    allowedHosts: previewHost ? [previewHost] : [],
    proxy: { "/api": "http://127.0.0.1:4311" },
  },
});
