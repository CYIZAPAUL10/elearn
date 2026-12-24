// The API answers only callers that send this key, so nobody can go around the website.
// It is a server-side secret: never give it a NEXT_PUBLIC_ name.
export const API_KEY_HEADER = "x-api-key";
export function apiKeyHeaders(): Record<string, string> {
  const key = process.env.API_ACCESS_KEY;
  return key ? { [API_KEY_HEADER]: key } : {};
}