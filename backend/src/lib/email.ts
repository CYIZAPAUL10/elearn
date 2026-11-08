import { Resend } from "resend";
import { env } from "../config/env";

export type EmailMessage = {
  to: string;
  subject: string;
  text: string; // plain-text alternative (required by the TRD)
  html: string;
};

let resend: Resend | null = null;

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

  if (env.EMAIL_PROVIDER === "resend") {
    if (!env.RESEND_API_KEY) throw new Error("RESEND_API_KEY is not set.");
    resend ??= new Resend(env.RESEND_API_KEY);
    const { error } = await resend.emails.send({
      from: env.EMAIL_FROM,
      to: msg.to,
      subject: msg.subject,
      text: msg.text,
      html: msg.html,
    });
    // The error can mention the recipient address, so we log only its name.
    if (error) throw new Error(`Email provider rejected the message: ${error.name}`);
    return;
  }

  throw new Error("No email provider is configured.");
}