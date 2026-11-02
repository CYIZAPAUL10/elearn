import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { revokeJoinCodeAction } from "@/app/actions/admin";
import InvitePeopleForm from "@/components/admin/InvitePeopleForm";
import JoinCodeForm from "@/components/admin/JoinCodeForm";
import SuccessMessage from "@/components/ui/SuccessMessage";
import { apiFetch } from "@/lib/api";
import { getCurrentUser, getOrganization } from "@/lib/session";
import styles from "./admin.module.css";

export const metadata: Metadata = { title: "Manage your organisation" };

type PendingInvitation = { id: string; email: string; roles: string[]; expiresAt: string };
type JoinCode = { id: string; code: string; maxUses: number; usesCount: number; expiresAt: string };

const NOTICES: Record<string, string> = {
  code_revoked: "The join code was revoked.",
  code_revoke_failed:
    "The join code could not be revoked. It may already have been revoked.",
};

async function load<T>(path: string, key: string): Promise<T[] | null> {
  try {
    const res = await apiFetch(path);
    if (!res.ok) return null;
    const data = (await res.json()) as Record<string, T[]>;
    return data[key] ?? [];
  } catch {
    return null;
  }
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  if (!user.roles.includes("admin")) {
    return (
      <>
        <h1>You do not have access to this page</h1>
        <p>This page is for organisation admins. Ask your organisation if you need access.</p>
      </>
    );
  }

  const [org, invitations, codes, { notice }] = await Promise.all([
    getOrganization(),
    load<PendingInvitation>("/orgs/current/invitations", "invitations"),
    load<JoinCode>("/orgs/current/join-codes", "joinCodes"),
    searchParams,
  ]);
  const noticeText = notice && Object.hasOwn(NOTICES, notice) ? NOTICES[notice] : null;

  return (
    <>
      <h1>Manage {org?.name ?? "your organisation"}</h1>
      {noticeText ? <SuccessMessage message={noticeText} /> : null}

      <section aria-labelledby="invite-heading" className={styles.section}>
        <h2 id="invite-heading">Invite people by email</h2>
        <InvitePeopleForm />
      </section>

      <section aria-labelledby="pending-heading" className={styles.section}>
        <h2 id="pending-heading">Pending invitations</h2>
        {invitations === null ? (
          <p>We could not load the invitations. Please try again later.</p>
        ) : invitations.length === 0 ? (
          <p>There are no pending invitations.</p>
        ) : (
          <div role="region" aria-labelledby="pending-heading" tabIndex={0} className={styles.scroll}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Email address</th>
                  <th scope="col">Roles</th>
                  <th scope="col">Expires</th>
                </tr>
              </thead>
              <tbody>
                {invitations.map((i) => (
                  <tr key={i.id}>
                    <td>{i.email}</td>
                    <td>{i.roles.join(", ")}</td>
                    <td>{formatDate(i.expiresAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section aria-labelledby="codes-heading" className={styles.section}>
        <h2 id="codes-heading">Join codes</h2>
        <p>
          People who registered on their own can enter a join code on their
          dashboard to join your organisation as learners. Share the code
          only with the people you want to join.
        </p>
        <JoinCodeForm />
        {codes === null ? (
          <p>We could not load the join codes. Please try again later.</p>
        ) : codes.length === 0 ? (
          <p>There are no active join codes.</p>
        ) : (
          <div role="region" aria-labelledby="codes-heading" tabIndex={0} className={styles.scroll}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Code</th>
                  <th scope="col">Used</th>
                  <th scope="col">Expires</th>
                  <th scope="col">Action</th>
                </tr>
              </thead>
              <tbody>
                {codes.map((c) => (
                  <tr key={c.id}>
                    <td className={styles.code}>{c.code}</td>
                    <td>
                      {c.usesCount} of {c.maxUses}
                    </td>
                    <td>{formatDate(c.expiresAt)}</td>
                    <td>
                      <form action={revokeJoinCodeAction}>
                        <input type="hidden" name="id" value={c.id} />
                        <button type="submit" className={styles.linkButton}>
                          Revoke
                          <span className={styles.visuallyHidden}> code {c.code}</span>
                        </button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}