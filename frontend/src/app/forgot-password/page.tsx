import type { Metadata } from "next";
import Link from "next/link";
import ForgotPasswordForm from "@/components/auth/ForgotPasswordForm";
import AuthShell from "@/components/ui/AuthShell";
import UrlNotice from "@/components/ui/UrlNotice";

export const metadata: Metadata = { title: "Forgot your password?" };

export default async function ForgotPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  const { notice } = await searchParams;
  return (
    <AuthShell title="Forgot your password?">
      {notice === "sent" ? (
        <UrlNotice message="If we found an account with an email address, we sent it a message. Open the link in it to continue. If nothing arrives in a few minutes, look in your spam folder." />
      ) : null}
      <p>Enter your email address or username. We will send a link to the email address on your account.</p>
      <ForgotPasswordForm />
      <p>
        No email address on your account? Ask an admin at RATA for a reset code, then{" "}
        <Link href="/reset-password">use your reset code</Link>.
      </p>
      <p>
        <Link href="/login">Back to sign in</Link>
      </p>
    </AuthShell>
  );
}
