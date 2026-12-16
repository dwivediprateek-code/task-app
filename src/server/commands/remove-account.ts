import { createInterface, type Interface } from "node:readline/promises";
import { readConfig } from "../config.ts";
import { connect } from "../db/connect.ts";
import { accountForRemoval, emailKey, removeAccount } from "../features/accounts/index.ts";

/**
 * Node 22.23.3: question() never settles if the input closes first. The close event counts as
 * an empty answer, so the command always finishes instead of hanging.
 */
async function askForEmail(questioner: Interface, prompt: string): Promise<string> {
  const closed = new Promise<string>((resolve) => {
    questioner.once("close", () => resolve(""));
  });
  try {
    const answer = questioner.question(prompt).catch(() => "");
    return await Promise.race([answer, closed]);
  } catch {
    return "";
  }
}

async function main(): Promise<number> {
  const email = process.argv[2] ?? "";
  if (!email.trim()) {
    console.error("Give an email address: npm run remove-account -- name@example.com");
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
  let input: Interface | undefined;
  try {
    const account = await accountForRemoval(owner, email);
    if (!account) {
      console.error("No account has that email.");
      return 1;
    }

    console.log(`Copy: ${config.APP_COPY}`);
    console.log(`Account: ${account.email}`);
    console.log("Everything in this account will be gone for good.");

    input = createInterface({ input: process.stdin, output: process.stdout });
    const typed = await askForEmail(input, "Type the email to confirm: ");
    if (emailKey(typed) !== account.emailKey) {
      console.log("Nothing was removed.");
      return 1;
    }

    const removed = await removeAccount(owner, {
      accountId: account.id,
      emailKey: account.emailKey,
    });
    if (!removed.ok) {
      console.log("Nothing was removed.");
      return 1;
    }
    console.log("Account removed.");
    return 0;
  } catch {
    console.error(
      "Couldn't reach the database. Check that it is running and the settings are right.",
    );
    return 1;
  } finally {
    input?.close();
    await owner.destroy().catch(() => undefined);
  }
}

process.exitCode = await main();
