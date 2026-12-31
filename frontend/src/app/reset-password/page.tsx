import type { Metadata } from "next";
import Link from "next/link";
import ResetPasswordForm from "@/components/auth/ResetPasswordForm";
import AuthShell from "@/components/ui/AuthShell";

export const metadata: Metadata = { title: "Choose a new password" };

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string | string[] }>;
}) {
  const { code } = await searchParams;
  // The link in the email carries the code, so nobody has to copy it.
  const fromEmail = typeof code === "string" && /^[A-Za-z0-9-]{12,14}$/.test(code) ? code : undefined;
  return (
    <AuthShell title={fromEmail ? "Choose a new password" : "Use a password reset code"}>
      <p>
        {fromEmail
          ? "Your reset code is already filled in. Enter your email address or username, then choose a new password."
          : "Enter the code from your email, or the code an admin gave you."}{" "}
        The code works once and expires after 1 hour.
      </p>
      <ResetPasswordForm code={fromEmail} />
      <p>
        <Link href="/forgot-password">Send me a new link</Link>
      </p>
      <p>
        <Link href="/login">Back to sign in</Link>
      </p>
    </AuthShell>
  );
}
