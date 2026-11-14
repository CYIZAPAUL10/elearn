import Link from "next/link";

export default function LoadError() {
  return (
    <>
      <h1>We could not load this page</h1>
      <p>Please try again in a few minutes. If it keeps happening, tell your organisation.</p>
      <p>
        <Link href="/dashboard">Back to your dashboard</Link>
      </p>
    </>
  );
}