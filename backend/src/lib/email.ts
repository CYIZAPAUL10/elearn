import { env } from "../config/env";

export type EmailMessage = {
  to: string;
  subject: string;
  text: string; // plain-text alternative (required by the TRD)
  html: string;
};

export async function sendEmail(msg: EmailMessage) {
  if (env.EMAIL_PROVIDER === "console") {
    // Emails contain one-time links, so they must never be printed in production.
    if (env.NODE_ENV === "production") {
      throw new Error("The console email provider cannot be used in production.");
    }
    console.log(
      `\n=== EMAIL (development only) ===\nFrom: ${env.EMAIL_FROM}\nTo: ${msg.to}\nSubject: ${msg.subject}\n\n${msg.text}\n=== END EMAIL ===\n`,
    );
    return;
  }
  throw new Error("No email provider is configured.");
}