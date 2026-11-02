import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <>
      <h1>Page not found</h1>
      <p>
        We could not find the page you asked for. The address may be mistyped,
        or the page may have moved.
      </p>
      <p>
        <Link href="/">Go to the home page</Link>
      </p>
    </>
  );
}