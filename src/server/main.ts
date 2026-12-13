import { readConfig } from "./config.ts";
import { openDatabase } from "./db/open-database.ts";
import { buildServer } from "./http/build-server.ts";

const config = readConfig();
const database = openDatabase(config);

const server = await buildServer({
  log: true,
  databaseIsUp: database.isUp,
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    void server.close().then(() => database.close());
  });
}

// N-003: never on any other address. Tailscale brings the owner's devices here.
await server.listen({ host: "127.0.0.1", port: config.APP_PORT });
