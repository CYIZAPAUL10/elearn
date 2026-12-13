 import { parseKey, type AtKey } from "./crypto";

const LABEL = /^[A-Za-z0-9_-]{1,16}$/;

// Written as "label:base64key", with several separated by commas, for example "k2:...,k1:...".
// The first key encrypts new data. All of them can read, so a key can be replaced without losing data.
export function parseKeys(raw: string | undefined): AtKey[] {
  if (!raw || !raw.trim()) return [];
  return raw.split(",").map((item) => {
    const i = item.indexOf(":");
    const id = item.slice(0, i).trim();
    if (i <= 0 || !LABEL.test(id)) throw new Error("Each AT key must look like label:base64key.");
    return { id, bytes: parseKey(item.slice(i + 1)) };
  });
}