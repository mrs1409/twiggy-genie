import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from "node:crypto";

// scrypt is slow and memory-hungry on purpose, so guessing passwords from a
// leaked hash is expensive. Settings follow the OWASP recommendation.
const OPTIONS: ScryptOptions = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const KEY_BYTES = 32;

const derive = (password: string, salt: Buffer) =>
  new Promise<Buffer>((resolve, reject) =>
    scrypt(password, salt, KEY_BYTES, OPTIONS, (error, key) => (error ? reject(error) : resolve(key))),
  );

// Stored as salt.key. The random salt gives equal passwords different hashes.
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return `${salt.toString("base64url")}.${(await derive(password, salt)).toString("base64url")}`;
}

// With no stored hash (unknown email) it still does the slow work, so the
// response time does not reveal which emails have an account.
export async function passwordMatches(password: string, stored: string | null): Promise<boolean> {
  const [salt, key] = (stored ?? "").split(".").map((part) => Buffer.from(part, "base64url"));
  const actual = await derive(password, stored ? salt : randomBytes(16));
  return stored !== null && timingSafeEqual(actual, key);
}
