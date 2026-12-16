import { readFileSync } from "node:fs";
import { join } from "node:path";

export const screensFolder = join(import.meta.dirname, "../../../dist/web");

/**
 * AC-010.10: the version of the screens this server is serving. It is read once at start, and
 * `"dev"` when there is no built copy (Vite dev serves the screens itself).
 */
export function readAppVersion(folder: string = screensFolder): string {
  try {
    const parsed = JSON.parse(readFileSync(join(folder, "version.json"), "utf8")) as {
      version?: unknown;
    };
    return typeof parsed.version === "string" && parsed.version !== "" ? parsed.version : "dev";
  } catch {
    return "dev";
  }
}
