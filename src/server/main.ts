import { readConfig } from "./config.ts";
import { openDatabase } from "./db/open-database.ts";
import {
  deleteExpiredLinks,
  deleteExpiredSessions,
  deleteOldTries,
} from "./features/accounts/index.ts";
import { purgeTrash } from "./features/tasks/index.ts";
import { buildServer } from "./http/build-server.ts";

const config = readConfig();
const database = openDatabase(config);

const server = await buildServer({ database, config, log: true });

async function tidyAccounts(): Promise<void> {
  const now = new Date();
  await deleteExpiredSessions(database.accounts, now);
  await deleteOldTries(database.accounts, now);
  await deleteExpiredLinks(database.accounts, now);
}

// AC-001.3 and AC-007: old sessions, tries and links are tidied at start and every hour. A
// database outage at boot must not stop the server: /api/health is how the owner sees that it is unreachable.
try {
  await tidyAccounts();
} catch {
  // The next hourly pass tries again.
}
try {
  await purgeTrash(database, new Date());
} catch {
  // The next daily pass tries again.
}
const cleanUp = setInterval(
  () => {
    tidyAccounts().catch(() => undefined);
  },
  60 * 60 * 1000,
);
cleanUp.unref();
const purge = setInterval(
  () => {
    purgeTrash(database, new Date()).catch(() => undefined);
  },
  24 * 60 * 60 * 1000,
);
purge.unref();

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    clearInterval(cleanUp);
    clearInterval(purge);
    void server.close().then(() => database.close());
  });
}

// N-003: never on any other address. Tailscale brings the owner's devices here.
await server.listen({ host: "127.0.0.1", port: config.APP_PORT });
