import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Your account was deleted", robots: { index: false } };

export default function AccountDeletedPage() {
  return (
    <>
      <h1>Your account was deleted</h1>
      <p>Your sign-in details and learning records were erased, and you are signed out. Thank you for learning with us.</p>
      <p>
        <Link href="/">Go to the home page</Link>
      </p>
    </>
  );
}