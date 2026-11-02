import { z } from "zod";

export const registerBody = z
  .object({
    displayName: z.string().trim().min(1, "Enter your name.").max(100),
    email: z.string().trim().toLowerCase().email("Enter a valid email address.").max(254).optional(),
    username: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9_.-]{3,30}$/, "Use 3 to 30 letters, numbers, dots, dashes or underscores.")
      .optional(),
    password: z.string().max(128, "Use at most 128 characters."),
  })
  .refine((d) => d.email || d.username, {
    message: "Enter an email address or choose a username.",
    path: ["email"],
  });

export const loginBody = z.object({
  identifier: z.string().trim().toLowerCase().min(1, "Enter your email or username.").max(254),
  password: z.string().min(1, "Enter your password.").max(128),
});