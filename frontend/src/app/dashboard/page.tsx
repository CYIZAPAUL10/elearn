import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import JoinOrgForm from "@/components/auth/JoinOrgForm";
import SuccessMessage from "@/components/ui/SuccessMessage";
import { getCurrentUser, getOrganization } from "@/lib/session";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const [org, { notice }] = await Promise.all([getOrganization(), searchParams]);

  return (
    <>
      <h1>Welcome, {user.displayName}</h1>
      {notice === "joined" ? (
        <SuccessMessage message="You have joined your organisation." />
      ) : null}
      <p>You are signed in with these roles: {user.roles.join(", ")}.</p>

      {org ? (
        <p>Your organisation: {org.name}.</p>
      ) : (
        <section aria-labelledby="join-heading">
          <h2 id="join-heading">Join your organisation</h2>
          <p>
            If your organisation gave you a join code, enter it here. You can
            do this once.
          </p>
          <JoinOrgForm />
        </section>
      )}

      {user.roles.includes("admin") ? (
        <p>
          <Link href="/admin">Manage your organisation</Link>
        </p>
      ) : null}
    </>
  );
}