import { readConfig } from "../config.ts";
import { connect } from "../db/connect.ts";
import { migrate } from "../db/migrate.ts";

const owner = connect(readConfig(), "owner");
try {
  const applied = await migrate(owner);
  console.log(applied.length ? `migrate: applied ${applied.join(", ")}` : "migrate: up to date");
} finally {
  await owner.destroy();
}
