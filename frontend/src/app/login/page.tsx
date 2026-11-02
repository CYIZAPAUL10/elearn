import type { Metadata } from "next";
import GoogleButton from "@/components/auth/GoogleButton";
import LoginForm from "@/components/auth/LoginForm";
import PageNotice from "@/components/auth/PageNotice";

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
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const message =
    error && Object.hasOwn(MESSAGES, error) ? MESSAGES[error] : undefined;

  return (
    <>
      <h1>Sign in</h1>
      {message ? <PageNotice message={message} /> : null}
      <GoogleButton />
      <p>Or sign in with your email or username.</p>
      <LoginForm />
    </>
  );
}