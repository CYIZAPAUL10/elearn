import type { Metadata } from "next";
import Link from "next/link";
import ResetPasswordForm from "@/components/auth/ResetPasswordForm";
import AuthShell from "@/components/ui/AuthShell";
export const metadata: Metadata = { title: "Use a password reset code" };
export default function ResetPasswordPage() {
  return (
    <AuthShell title="Use a password reset code">
      <p>
        If you forgot your password and have no email address on your account,
        ask your organisation admin for a reset code. The code works once and
        expires after 1 hour.
      </p>
      <ResetPasswordForm />
      <p>
        <Link href="/login">Back to sign in</Link>
      </p>
    </AuthShell>
  );
}