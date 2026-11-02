import type { Metadata } from "next";
import GoogleButton from "@/components/auth/GoogleButton";
import RegisterForm from "@/components/auth/RegisterForm";

export const metadata: Metadata = { title: "Create an account" };

export default function RegisterPage() {
  return (
    <>
      <h1>Create an account</h1>
      <GoogleButton />
      <p>Or create an account with your email or a username.</p>
      <RegisterForm />
    </>
  );
}