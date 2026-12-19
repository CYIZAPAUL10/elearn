import { z } from "zod";
import { cleanDisplayName } from "../account/display-name";
export const ROLE_VALUES = ["learner", "instructor", "admin"] as const;
export const REMOVE_PHRASE = "delete this person";
// Capital letters and extra spaces do not matter.
export function removePhraseMatches(input: unknown): boolean {
  return typeof input === "string" && input.trim().replace(/\s+/g, " ").toLowerCase() === REMOVE_PHRASE;
}
const blankToUndefined = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);
const nameField = z
  .string()
  .refine((v) => cleanDisplayName(v) !== null, "Enter a name of 1 to 80 characters, without control characters.")
  .transform((v) => cleanDisplayName(v) as string);
const emailText = z.string().trim().toLowerCase().email("Enter a valid email address.").max(254);
const usernameText = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9_.-]{3,30}$/, "Use 3 to 30 letters, numbers, dots, dashes or underscores.");
// The password itself is checked separately, with the same rules as registration.
export const createMemberBody = z
  .object({
    displayName: nameField,
    email: z.preprocess(blankToUndefined, emailText.optional()),
    username: z.preprocess(blankToUndefined, usernameText.optional()),
    password: z.string().max(128, "Use at most 128 characters."),
    roles: z.array(z.enum(ROLE_VALUES)).min(1, "Choose at least one role.").max(3),
  })
  .refine((d) => d.email || d.username, {
    message: "Enter an email address or choose a username.",
    path: ["email"],
  });
// undefined means "leave as it is". null means "remove it".
export const detailsBody = z
  .object({
    displayName: nameField.optional(),
    email: z.union([emailText, z.null()]).optional(),
    username: z.union([usernameText, z.null()]).optional(),
  })
  .refine((d) => d.displayName !== undefined || d.email !== undefined || d.username !== undefined, {
    message: "Change at least one detail.",
    path: ["displayName"],
  });
export const passwordBody = z.object({
  password: z.string().max(128, "Use at most 128 characters."),
});
export const removeBody = z.object({ confirm: z.unknown() });