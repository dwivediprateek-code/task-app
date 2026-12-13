import { existsSync } from "node:fs";
import { z } from "zod";

const port = z.coerce.number().int().min(1).max(65535);

const configSchema = z.object({
  APP_COPY: z.enum(["preview", "live"]),
  APP_PORT: port,
  DB_HOST: z.string().min(1),
  DB_PORT: port,
  DB_NAME: z.string().min(1),
  DB_OWNER_PASSWORD: z.string().min(1),
  DB_ACCOUNTS_PASSWORD: z.string().min(1),
  DB_PRODUCT_PASSWORD: z.string().min(1),
});

export type Config = z.infer<typeof configSchema>;

/** Real environment variables win over .env. */
export function readConfig(): Config {
  if (existsSync(".env")) process.loadEnvFile(".env");
  const result = configSchema.safeParse(process.env);
  if (!result.success) {
    // Names only: a value could be a password.
    const names = result.error.issues.map((issue) => issue.path.join("."));
    throw new Error(`Missing or wrong settings: ${names.join(", ")}. See .env.example`);
  }
  return result.data;
}
