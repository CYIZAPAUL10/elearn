import type { Metadata } from "next";
import Link from "next/link";
import GoogleButton from "@/components/auth/GoogleButton";
import LoginForm from "@/components/auth/LoginForm";
import PageNotice from "@/components/auth/PageNotice";
import AuthShell from "@/components/ui/AuthShell";
import form from "@/components/ui/Form.module.css";
import UrlNotice from "@/components/ui/UrlNotice";
export const metadata: Metadata = { title: "Sign in" };
const MESSAGES: Record<string, string> = {
  google_cancelled:
    "Google sign-in was cancelled. You can try again or sign in with your email.",
  google_failed: "We could not sign you in with Google. Please try again.",
  google_unavailable:
    "Google sign-in is not available right now. Please sign in with your email and password.",
  google_email_exists:
    "An account with your Google email address already exists. Please sign in with your email and password instead.",
};
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { error, notice } = await searchParams;
  const message =
    error && Object.hasOwn(MESSAGES, error) ? MESSAGES[error] : undefined;
  return (
    <AuthShell title="Sign in">
      {notice === "password_changed" ? (
        <UrlNotice message="Your password was changed. Sign in with your new password." />
      ) : null}
      {message ? <PageNotice message={message} /> : null}
      <GoogleButton />
      <p className={form.divider}>Or sign in with your email or username.</p>
      <LoginForm />
      <p>
        <Link href="/reset-password">I have a password reset code</Link>
      </p>
    </AuthShell>
  );
}
