import { safeHref } from "../lesson/render";

export type LinkTextCheck = "ok" | "empty" | "bare_address" | "generic";

const GENERIC = new Set(["here", "click here", "link", "this link", "read more", "more", "click", "learn more", "this"]);

// A bare address as link text is a publish-blocking error. Vague text is advice only.
export function checkLinkText(text: string): LinkTextCheck {
  const t = text.trim().replace(/\s+/g, " ");
  if (t === "") return "empty";
  if (/^(https?:\/\/|www\.|mailto:)\S*$/i.test(t)) return "bare_address";
  if (GENERIC.has(t.toLowerCase().replace(/[.!:]+$/, ""))) return "generic";
  return "ok";
}

export function normaliseAddress(input: string): { href: string } | { error: string } {
  const value = input.trim();
  if (value === "") return { error: "Enter a web address." };
  const href = safeHref(value);
  if (href) return { href };
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    return { error: "For an email address, start with mailto: for example mailto:name@example.org." };
  }
  if (/^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(value)) {
    return { error: "Start the address with https:// for example https://example.org." };
  }
  return { error: "This address is not allowed. Links must start with http://, https:// or mailto:." };
}