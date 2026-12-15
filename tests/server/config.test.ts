import { expect, test } from "vitest";
import { parseConfig, readConfig } from "../../src/server/config.ts";
import { connect } from "../../src/server/db/connect.ts";

const liveRuntime = {
  APP_COPY: "live",
  APP_PORT: "4320",
  APP_ORIGINS: "https://prateek-ubuntu.tailbfa444.ts.net:10444",
  DB_HOST: "127.0.0.1",
  DB_PORT: "5545",
  DB_NAME: "taskapp_live",
  DB_ACCOUNTS_PASSWORD: "accounts-only-in-this-test",
  DB_PRODUCT_PASSWORD: "product-only-in-this-test",
};

test("AC-008.5 the live service starts without the owner password", () => {
  const config = parseConfig(liveRuntime);
  expect(config.APP_COPY).toBe("live");
  expect(config.DB_OWNER_PASSWORD).toBeUndefined();
});

test("AC-008.7 an owner command without its admin password says so plainly", () => {
  const { DB_OWNER_PASSWORD: _owner, ...runtime } = readConfig();
  expect(() => connect({ ...runtime }, "owner")).toThrow(/owner database password/i);
});

test("AC-008.5 a missing address is refused, never replaced by the preview's address", () => {
  const { APP_ORIGINS: _origins, ...withoutOrigins } = liveRuntime;
  expect(() => parseConfig(withoutOrigins)).toThrow(/Missing or wrong settings: APP_ORIGINS/);
});

test("AC-008.5 a wrong setting is refused with its name and no setting values", () => {
  const wrong = {
    ...liveRuntime,
    APP_COPY: "staging",
    DB_ACCOUNTS_PASSWORD: "accounts-secret-value",
  };
  let message = "";
  try {
    parseConfig(wrong);
  } catch (error) {
    message = error instanceof Error ? error.message : String(error);
  }
  expect(message).toBe("Missing or wrong settings: APP_COPY. See .env.example");
  expect(message).not.toContain("accounts-secret-value");
});
