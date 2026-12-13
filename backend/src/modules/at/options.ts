export const AT_OPTIONS = [
  { id: "screen_reader", label: "Screen reader" },
  { id: "magnifier", label: "Screen magnifier or zoom" },
  { id: "voice_control", label: "Voice control" },
  { id: "switch_access", label: "Switch access" },
  { id: "keyboard_only", label: "Keyboard only, without a mouse" },
  { id: "captions", label: "Captions or transcripts" },
  { id: "other", label: "Other assistive technology" },
  { id: "none", label: "I do not use assistive technology" },
] as const;

const IDS: string[] = AT_OPTIONS.map((o) => o.id);

// Returns the choices once each in a fixed order, or null when the input is not acceptable:
// not a list, empty, an unknown value, or "none" mixed with other choices.
export function cleanSelection(input: unknown): string[] | null {
  if (!Array.isArray(input) || input.length === 0) return null;
  if (!input.every((v) => typeof v === "string" && IDS.includes(v))) return null;
  const picked = IDS.filter((id) => input.includes(id));
  if (picked.includes("none") && picked.length > 1) return null;
  return picked;
}