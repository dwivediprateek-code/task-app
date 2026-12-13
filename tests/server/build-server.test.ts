import { expect, test } from "vitest";
import { buildServer } from "../../src/server/http/build-server.ts";

test.each([
  { up: true, code: 200, database: "connected" },
  { up: false, code: 503, database: "unreachable" },
])("health says $database", async ({ up, code, database }) => {
  const server = await buildServer({ databaseIsUp: async () => up });
  const response = await server.inject("/api/health");
  expect(response.statusCode).toBe(code);
  expect(response.json()).toEqual({ database });
  await server.close();
});

// specs/architecture.md, "Sharing this computer with other apps"
test("N-003 no header acts on the owner's other apps", async () => {
  const server = await buildServer({ databaseIsUp: async () => true });
  for (const url of ["/api/health", "/missing"]) {
    const { headers } = await server.inject(url);
    expect(headers["content-security-policy"]).toContain("default-src 'self'");
    expect(headers).not.toHaveProperty("strict-transport-security");
    expect(headers).not.toHaveProperty("clear-site-data");
  }
  await server.close();
});
