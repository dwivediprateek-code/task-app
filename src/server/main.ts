import { readConfig } from "./config.ts";
import { openDatabase } from "./db/open-database.ts";
import { deleteExpiredSessions } from "./features/accounts/index.ts";
import { buildServer } from "./http/build-server.ts";

const config = readConfig();
const database = openDatabase(config);

const server = await buildServer({ database, config, log: true });

// AC-001.3: old sessions are tidied at start and every hour.
await deleteExpiredSessions(database.accounts, new Date());
const cleanUp = setInterval(
  () => {
    void deleteExpiredSessions(database.accounts, new Date());
  },
  60 * 60 * 1000,
);
cleanUp.unref();

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    clearInterval(cleanUp);
    void server.close().then(() => database.close());
  });
}

// N-003: never on any other address. Tailscale brings the owner's devices here.
await server.listen({ host: "127.0.0.1", port: config.APP_PORT });
