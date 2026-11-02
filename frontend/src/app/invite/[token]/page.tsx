import type { Metadata } from "next";
import Link from "next/link";
import InviteForm from "@/components/auth/InviteForm";
import { apiFetch } from "@/lib/api";

export const metadata: Metadata = {
  title: "Accept your invitation",
  robots: { index: false },
};

type Invite = {
  organizationName: string;
  email: string;
  roles: string[];
  expiresAt: string;
};

export default async function InvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  let invite: Invite | null = null;
  let unreachable = false;
  try {
    const res = await apiFetch(`/invitations/${encodeURIComponent(token)}`);
    if (res.ok) invite = (await res.json()) as Invite;
  } catch {
    unreachable = true;
  }

  if (!invite) {
    return (
      <>
        <h1>
          {unreachable
            ? "We could not check your invitation"
            : "This invitation link cannot be used"}
        </h1>
        <p>
          {unreachable
            ? "Please try again in a few minutes."
            : "It may have expired or already been used. Ask your organisation to send you a new invitation."}
        </p>
        <p>
          Already have an account? <Link href="/login">Sign in</Link>
        </p>
      </>
    );
  }

  return (
    <>
      <h1>Join {invite.organizationName}</h1>
      <p>
        You have been invited as: {invite.roles.join(", ")}. Your account will
        use the email address {invite.email}.
      </p>
      <InviteForm token={token} />
    </>
  );
}