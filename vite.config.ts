import { execFileSync } from "node:child_process";
import { readdirSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

// scripts/dev.sh sets this to the private Tailscale name. Vite refuses names it doesn't know.
const previewHost = process.env["PREVIEW_HOST"];

function shortCommit(): string {
  try {
    return execFileSync("git", ["rev-parse", "--short", "HEAD"], { encoding: "utf8" }).trim();
  } catch {
    return "dev";
  }
}

/** AC-010.10: one version for the whole build, from TASKAPP_VERSION or the commit and time. */
function appVersion(): string {
  const given = process.env["TASKAPP_VERSION"];
  if (given) return given;
  const stamp = new Date().toISOString().replace(/[-:.TZ]/g, "");
  return `${shortCommit()}-${stamp}`;
}

function publicFiles(folder: string, prefix = ""): string[] {
  let names: string[];
  try {
    names = readdirSync(folder);
  } catch {
    return [];
  }
  const files: string[] = [];
  for (const name of names) {
    const full = join(folder, name);
    if (statSync(full).isDirectory()) files.push(...publicFiles(full, `${prefix}${name}/`));
    else files.push(`/${prefix}${name}`);
  }
  return files;
}

/**
 * D-048: a small plugin of our own writes /sw.js, version.json and the file list. The worker
 * stays at /sw.js with scope / (ADR 0010).
 */
function offlineFiles(version: string): Plugin {
  const publicDir = resolve(import.meta.dirname, "src/web/public");
  return {
    name: "taskapp-offline-files",
    apply: "build",
    generateBundle(_options, bundle) {
      const emitted = Object.values(bundle).map((item) => `/${item.fileName}`);
      const files = [
        ...new Set(["/", "/index.html", ...emitted, ...publicFiles(publicDir), "/version.json"]),
      ];
      const worker = bundle["sw.js"];
      if (!worker) throw new Error("the service worker was not built as sw.js");
      const source =
        worker.type === "chunk"
          ? worker.code
          : typeof worker.source === "string"
            ? worker.source
            : new TextDecoder().decode(worker.source);
      const replaced = source
        .replaceAll("self.__APP_FILES__", JSON.stringify(files))
        .replaceAll("self.__APP_VERSION__", JSON.stringify(version));
      if (worker.type === "chunk") worker.code = replaced;
      else worker.source = replaced;
    },
    writeBundle(options) {
      const outDir = options.dir ?? resolve(import.meta.dirname, "dist/web");
      writeFileSync(join(outDir, "version.json"), JSON.stringify({ version }));
    },
  };
}

const version = appVersion();

export default defineConfig({
  root: "src/web",
  define: {
    __APP_VERSION__: JSON.stringify(version),
  },
  plugins: [react(), offlineFiles(version)],
  build: {
    outDir: "../../dist/web",
    emptyOutDir: true,
    rolldownOptions: {
      input: {
        main: resolve(import.meta.dirname, "src/web/index.html"),
        sw: resolve(import.meta.dirname, "src/web/service-worker/sw.ts"),
      },
      output: {
        entryFileNames: (chunk) => (chunk.name === "sw" ? "sw.js" : "assets/[name]-[hash].js"),
        chunkFileNames: "assets/[name]-[hash].js",
        assetFileNames: "assets/[name]-[hash][extname]",
      },
    },
  },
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
