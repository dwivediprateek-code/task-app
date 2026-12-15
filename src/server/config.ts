import { existsSync } from "node:fs";
import { z } from "zod";

const port = z.coerce.number().int().min(1).max(65535);

/** An address a browser sends in `Origin`: no path, no trailing slash, no `www.` surprise. */
function isOrigin(value: string): boolean {
  try {
    return new URL(value).origin === value;
  } catch {
    return false;
  }
}

const configSchema = z.object({
  APP_COPY: z.enum(["preview", "live"]),
  APP_PORT: port,
  // Its own link and the local address. Matched exactly, port included (AC-001.10).
  APP_ORIGINS: z
    .string()
    .default("http://127.0.0.1:4310")
    .transform((text) =>
      text
        .split(",")
        .map((part) => part.trim())
        .filter(Boolean),
    )
    .refine((list) => list.length > 0, "must name at least one address")
    .refine(
      (list) => list.every(isOrigin),
      "each address must be an origin such as http://127.0.0.1:4310",
    ),
  DB_HOST: z.string().min(1),
  DB_PORT: port,
  DB_NAME: z.string().min(1),
  // The live service starts without it; only the commands and update need the owner role.
  DB_OWNER_PASSWORD: z.string().min(1).optional(),
  DB_ACCOUNTS_PASSWORD: z.string().min(1),
  DB_PRODUCT_PASSWORD: z.string().min(1),
});

export type Config = z.infer<typeof configSchema>;

/** The settings only, so a test can prove which ones a copy needs. */
export function parseConfig(environment: NodeJS.ProcessEnv): Config {
  const result = configSchema.safeParse(environment);
  if (!result.success) {
    // Names only: a value could be a password.
    const names = result.error.issues.map((issue) => issue.path.join("."));
    throw new Error(`Missing or wrong settings: ${names.join(", ")}. See .env.example`);
  }
  return result.data;
}

/** Real environment variables win over .env. */
export function readConfig(): Config {
  if (existsSync(".env")) process.loadEnvFile(".env");
  return parseConfig(process.env);
}
