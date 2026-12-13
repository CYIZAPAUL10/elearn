import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

// AES-256-GCM. The stored text carries a version, the key's label, the random start value,
// the tamper check and the scrambled data. The label lets a key be replaced later.
export type AtKey = { id: string; bytes: Buffer };

const KEY_ID = /^[A-Za-z0-9_-]{1,16}$/;

export function parseKey(raw: string): Buffer {
  const bytes = Buffer.from(raw.trim(), "base64");
  if (bytes.length !== 32) throw new Error("The AT key must be 32 bytes, written in base64.");
  return bytes;
}

// "aad" ties the data to one person, so a copy moved to another row cannot be read.
export function encrypt(plain: string, key: AtKey, aad: string): string {
  if (!KEY_ID.test(key.id)) throw new Error("Invalid AT key label.");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key.bytes, iv);
  cipher.setAAD(Buffer.from(aad));
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return ["v1", key.id, iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), data.toString("base64url")].join(".");
}

export function decrypt(payload: string, keys: AtKey[], aad: string): string {
  const parts = payload.split(".");
  if (parts.length !== 5 || parts[0] !== "v1") throw new Error("Unreadable AT data.");
  const key = keys.find((k) => k.id === parts[1]);
  if (!key) throw new Error("No key for this AT data.");
  const decipher = createDecipheriv("aes-256-gcm", key.bytes, Buffer.from(parts[2]!, "base64url"));
  decipher.setAAD(Buffer.from(aad));
  decipher.setAuthTag(Buffer.from(parts[3]!, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(parts[4]!, "base64url")), decipher.final()]).toString("utf8");
}