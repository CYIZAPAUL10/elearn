import type { Metadata } from "next";
import GoogleButton from "@/components/auth/GoogleButton";
import RegisterForm from "@/components/auth/RegisterForm";
import AuthShell from "@/components/ui/AuthShell";
import form from "@/components/ui/Form.module.css";
export const metadata: Metadata = { title: "Create an account" };
export default function RegisterPage() {
  return (
    <AuthShell title="Create an account">
      <GoogleButton />
      <p className={form.divider}>Or create an account with your email or a username.</p>
      <RegisterForm />
    </AuthShell>
  );
}
