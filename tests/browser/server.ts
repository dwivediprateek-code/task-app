// Started by Playwright: the built app on its own port, with its own throwaway database.
import { buildServer } from "../../src/server/http/build-server.ts";
import { createTestDatabase } from "../test-database.ts";

// A fixed name, so a run that was cut short is cleaned up by the next one.
const database = await createTestDatabase("test_browser");
const server = await buildServer({ databaseIsUp: async () => true });

process.once("SIGTERM", () => {
  void server.close().then(() => database.drop());
});

await server.listen({ host: "127.0.0.1", port: 4330 });
