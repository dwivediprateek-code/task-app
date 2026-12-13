import { sql } from "kysely";
import { readConfig } from "./config.ts";
import { connect } from "./db/connect.ts";
import { buildServer } from "./http/build-server.ts";

const config = readConfig();
const product = connect(config, "product");

const server = await buildServer({
  log: true,
  databaseIsUp: () =>
    sql`select 1`.execute(product).then(
      () => true,
      () => false,
    ),
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    void server.close().then(() => product.destroy());
  });
}

// N-003: never on any other address. Tailscale brings the owner's devices here.
await server.listen({ host: "127.0.0.1", port: config.APP_PORT });
