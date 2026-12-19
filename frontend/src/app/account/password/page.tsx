import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import PasswordForm from "@/components/account/PasswordForm";
import Breadcrumb from "@/components/learner/Breadcrumb";
import { getCurrentUser } from "@/lib/session";
export const metadata: Metadata = { title: "Change your password", robots: { index: false } };
export default async function ChangePasswordPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return (
    <>
      <Breadcrumb
        items={[
          { label: "Dashboard", href: "/dashboard" },
          { label: "Your account", href: "/account" },
          { label: "Change your password" },
        ]}
      />
      <h1>Change your password</h1>
      <p>Use at least 10 characters. You will stay signed in here and be signed out on your other devices.</p>
      <PasswordForm />
      <p>
        <Link href="/account">Back to your account</Link>
      </p>
    </>
  );
}