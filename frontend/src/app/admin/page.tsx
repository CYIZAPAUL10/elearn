import type { Metadata } from "next";
import AccessNotice from "@/components/ui/AccessNotice";
import { Accessibility, ClipboardList, FileUp, GraduationCap, Users } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { revokeJoinCodeAction } from "@/app/actions/admin";
import InvitePeopleForm from "@/components/admin/InvitePeopleForm";
import JoinCodeForm from "@/components/admin/JoinCodeForm";
import ResetCodeForm from "@/components/admin/ResetCodeForm";
import PageNotice from "@/components/auth/PageNotice";
import Icon from "@/components/ui/Icon";
import AdminHeader from "@/components/admin/AdminHeader";
import UrlNotice from "@/components/ui/UrlNotice";
import { apiFetch } from "@/lib/api";
import { getCurrentUser, getOrganization } from "@/lib/session";
import styles from "./admin.module.css";
import tiles from "./tiles.module.css";
import { getAtSummary } from "@/lib/at.server";
export const metadata: Metadata = { title: "Manage your organisation" };
type PendingInvitation = { id: string; email: string; roles: string[]; expiresAt: string };
type JoinCode = { id: string; code: string; maxUses: number; usesCount: number; expiresAt: string };
type Member = {
  id: string;
  displayName: string;
  email: string | null;
  username: string | null;
  roles: string[];
};
const NOTICES: Record<string, { text: string; ok: boolean }> = {
  code_revoked: { text: "The join code was revoked.", ok: true },
  code_revoke_failed: {
    text: "The join code could not be revoked. It may already have been revoked.",
    ok: false,
  },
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
      <AccessNotice>This page is for organisation admins. Ask your organisation if you need access.</AccessNotice>
    );
  }
  const [org, invitations, codes, members, { notice }] = await Promise.all([
    getOrganization(),
    load<PendingInvitation>("/orgs/current/invitations", "invitations"),
    load<JoinCode>("/orgs/current/join-codes", "joinCodes"),
    load<Member>("/orgs/current/members", "members"),
    searchParams,
  ]);
  const at = await getAtSummary();
  const flash = notice && Object.hasOwn(NOTICES, notice) ? NOTICES[notice] : null;
  const tools: Array<{ href: string; label: string; icon: LucideIcon }> = [
    { href: "/admin/enrolments", label: "Enrol people in courses", icon: GraduationCap },
    { href: "/admin/people", label: "Manage people, roles and access", icon: Users },
    { href: "/admin/import", label: "Import invitations from a file", icon: FileUp },
    { href: "/admin/reports", label: "Progress and completion reports", icon: ClipboardList },
  ];
  if (at.ok) {
    tools.push({ href: "/admin/at", label: "Assistive technology totals", icon: Accessibility });
  }
  return (
    <div className="page-wide">
      <AdminHeader kind="home">Manage {org?.name ?? "your organisation"}</AdminHeader>
      {flash?.ok ? <UrlNotice message={flash.text} /> : null}
      {flash && !flash.ok ? <PageNotice message={flash.text} /> : null}
      <nav aria-label="Organisation tools">
        <ul className={tiles.tiles}>
          {tools.map((t) => (
            <li key={t.href}>
              <Link className={tiles.tile} href={t.href}>
                <span className={tiles.plate}>
                  <Icon icon={t.icon} />
                </span>
                <span>{t.label}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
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
      <section aria-labelledby="members-heading" className={styles.section}>
        <h2 id="members-heading">People in your organisation</h2>
        <p>
          If a learner without an email address forgets their password, create
          a reset code for them. They enter it on the page for reset codes.
          Reset codes are only available for learners.
        </p>
        {members === null ? (
          <p>We could not load the people list. Please try again later.</p>
        ) : members.length === 0 ? (
          <p>There is nobody in your organisation yet.</p>
        ) : (
          <div role="region" aria-labelledby="members-heading" tabIndex={0} className={styles.scroll}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Signs in with</th>
                  <th scope="col">Roles</th>
                  <th scope="col">Reset code</th>
                </tr>
              </thead>
              <tbody>
                {members.map((m) => {
                  const canReset =
                    m.id !== user.id && m.roles.every((r) => r === "learner");
                  return (
                    <tr key={m.id}>
                      <td>{m.displayName}</td>
                      <td>{m.email ?? m.username ?? "Not set"}</td>
                      <td>{m.roles.join(", ")}</td>
                      <td>
                        {canReset ? (
                          <ResetCodeForm userId={m.id} name={m.displayName} />
                        ) : (
                          <>
                            <span aria-hidden="true">{"\u2014"}</span>
                            <span className={styles.visuallyHidden}>Not available</span>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}