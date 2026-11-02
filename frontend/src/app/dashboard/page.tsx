import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <>
      <h1>Welcome, {user.displayName}</h1>
      <p>You are signed in with these roles: {user.roles.join(", ")}.</p>
    </>
  );
}