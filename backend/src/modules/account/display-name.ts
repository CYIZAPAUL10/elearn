// 1 to 80 characters, with spaces tidied. Control characters and the characters that
// flip the direction of text (used to disguise names) are refused.
export function cleanDisplayName(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const name = input.normalize("NFC").replace(/\s+/g, " ").trim();
  if ([...name].length < 1 || [...name].length > 80) return null;
  if (/[\p{Cc}\u202A-\u202E\u2066-\u2069]/u.test(name)) return null;
  return name;
}