import { randomInt } from "node:crypto";

// Same readable alphabet as join codes: no 0/O or 1/I/L.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function newResetCode() {
  let raw = "";
  for (let i = 0; i < 12; i++) raw += ALPHABET[randomInt(ALPHABET.length)];
  return {
    raw, // what we hash and compare
    display: `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8)}`,
  };
}

// Accepts "ab12 cd34 ef56", "AB12-CD34-EF56" and so on.
export function normalizeResetCode(input: string): string | null {
  const raw = input.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return raw.length === 12 ? raw : null;
}