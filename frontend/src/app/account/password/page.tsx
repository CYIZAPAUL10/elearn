import type { Metadata } from "next";
import { redirect } from "next/navigation";
import styles from "@/components/account/Account.module.css";
import AccountShell from "@/components/account/AccountShell";
import PasswordForm from "@/components/account/PasswordForm";
import { getCurrentUser } from "@/lib/session";
export const metadata: Metadata = { title: "Change your password", robots: { index: false } };
export default async function ChangePasswordPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return (
    <AccountShell current="/account/password" title="Change your password">
      <div className={styles.card}>
        <p>Use at least 10 characters. You will stay signed in here and be signed out on your other devices.</p>
        <PasswordForm />
      </div>
    </AccountShell>
  );
}
