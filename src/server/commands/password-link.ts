import { readConfig } from "../config.ts";
import { connect } from "../db/connect.ts";
import { makePasswordLink } from "../features/accounts/index.ts";

const localWarning = "Opens only on this computer, because the private link is off.";

/**
 * The first https address in APP_ORIGINS; otherwise, for the preview copy only, the private
 * link from PREVIEW_LINK; otherwise the local address, with a warning. The live copy never
 * uses the preview's private link.
 */
export function linkAddress(config: { APP_COPY: "preview" | "live"; APP_ORIGINS: string[] }): {
  address: string;
  warning: boolean;
} {
  const https = config.APP_ORIGINS.find((origin) => origin.startsWith("https://"));
  if (https) return { address: https, warning: false };
  const preview = process.env["PREVIEW_LINK"]?.trim();
  if (config.APP_COPY === "preview" && preview) return { address: preview, warning: false };
  return { address: config.APP_ORIGINS[0] ?? "", warning: true };
}

async function main(): Promise<number> {
  const email = process.argv[2] ?? "";
  if (!email.trim()) {
    console.error("Give an email address: npm run password-link -- name@example.com");
    return 1;
  }

  let config: ReturnType<typeof readConfig>;
  try {
    config = readConfig();
  } catch {
    console.error("Couldn't read the app's settings. Check .env.example.");
    return 1;
  }

  const owner = connect(config, "owner");
  try {
    const made = await makePasswordLink(owner, { email, now: new Date() });
    if (!made.ok) {
      console.error("No account has that email.");
      return 1;
    }
    const { address, warning } = linkAddress(config);
    console.log(`Copy: ${config.APP_COPY}`);
    console.log(`Email: ${made.email}`);
    console.log(`Link: ${address}/new-password#${made.secret}`);
    if (warning) console.log(localWarning);
    console.log(`Stops working: ${made.expiresAt.toISOString()}`);
    return 0;
  } catch {
    console.error(
      "Couldn't reach the database. Check that it is running and the settings are right.",
    );
    return 1;
  } finally {
    await owner.destroy().catch(() => undefined);
  }
}

process.exitCode = await main();
