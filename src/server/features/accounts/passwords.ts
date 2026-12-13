import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { normalizePassword } from "../../../shared/account-details.ts";

/** How strong the hash is: 2^cost rounds. Stored beside each hash so it can be raised later. */
export const defaultPasswordCost = 17;

const saltBytes = 16;
const keyBytes = 32;
const blockSize = 8;
const parallelisation = 1;
const maxMemory = 256 * 1024 * 1024;

/** The hasher is an object so a test can count the work instead of timing it. */
export type PasswordHasher = {
  hash: (password: string, cost: number) => Promise<string>;
  verify: (password: string, stored: string) => Promise<boolean>;
};

function deriveKey(password: string, salt: Buffer, cost: number, r: number, p: number) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(
      normalizePassword(password),
      salt,
      keyBytes,
      { N: 2 ** cost, r, p, maxmem: maxMemory },
      (error, key) => (error ? reject(error) : resolve(key)),
    );
  });
}

/** `scrypt$cost$r$p$salt$hash`, so a stored password carries the settings that made it. */
export async function hashPassword(
  password: string,
  cost: number = defaultPasswordCost,
): Promise<string> {
  const salt = randomBytes(saltBytes);
  const hash = await deriveKey(password, salt, cost, blockSize, parallelisation);
  return [
    "scrypt",
    cost,
    blockSize,
    parallelisation,
    salt.toString("base64"),
    hash.toString("base64"),
  ].join("$");
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, costText, rText, pText, saltText, hashText, ...rest] = stored.split("$");
  if (scheme !== "scrypt" || rest.length > 0) return false;
  const cost = Number(costText);
  const r = Number(rText);
  const p = Number(pText);
  if (!Number.isInteger(cost) || cost < 1 || cost > 22) return false;
  if (!Number.isInteger(r) || r < 1 || !Number.isInteger(p) || p < 1) return false;
  if (!saltText || !hashText) return false;

  const expected = Buffer.from(hashText, "base64");
  if (expected.length !== keyBytes) return false;
  const actual = await deriveKey(password, Buffer.from(saltText, "base64"), cost, r, p);
  return timingSafeEqual(actual, expected);
}

export const passwordHasher: PasswordHasher = { hash: hashPassword, verify: verifyPassword };
