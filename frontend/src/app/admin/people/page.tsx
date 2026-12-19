import type { Metadata } from "next";
import { Ban } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import styles from "@/app/admin/admin.module.css";
import AdminHeader from "@/components/admin/AdminHeader";
import AddPersonLink from "@/components/admin/AddPersonLink";
import PageNotice from "@/components/auth/PageNotice";
import Breadcrumb from "@/components/learner/Breadcrumb";
import AccessNotice from "@/components/ui/AccessNotice";
import StatusChip from "@/components/ui/StatusChip";
import { ROLE_LABEL, accountStatusLabel } from "@/lib/people";
import { getPeople } from "@/lib/people.server";
import { getCurrentUser } from "@/lib/session";
import ps from "./people.module.css";
export const metadata: Metadata = { title: "People, roles and access" };
function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = parts[0][0] ?? "";
  const last = parts.length > 1 ? (parts[parts.length - 1][0] ?? "") : "";
  return (first + last).toUpperCase();
}
const labelOf = (role: string) => (ROLE_LABEL as Record<string, string>)[role] ?? role;
export default async function PeoplePage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!user.roles.includes("admin")) {
    return (
      <AccessNotice>This page is for organisation admins. Ask your organisation if you need access.</AccessNotice>
    );
  }
  const [{ notice }, result] = await Promise.all([searchParams, getPeople()]);
  if (!result.ok && result.status === 401) redirect("/login");
  const people = result.ok ? result.data : [];
  const count = (role: string) => people.filter((m) => m.roles.includes(role as never)).length;
  const disabled = people.filter((m) => m.status === "disabled").length;
  return (
    <div className="page-wide">
      {notice === "not_found" ? <PageNotice message="That person was not found." /> : null}
      <Breadcrumb items={[{ label: "Manage your organisation", href: "/admin" }, { label: "People" }]} />
      <AdminHeader kind="people">People, roles and access</AdminHeader>
      <AddPersonLink />
      <p>
        Change what a person can do, or stop an account from signing in. Nothing is deleted: a disabled
        person keeps their progress and certificates, and you can enable the account again.
      </p>
      {!result.ok ? (
        <p>We could not load the people list. Please try again later.</p>
      ) : people.length === 0 ? (
        <p>There is nobody in your organisation yet.</p>
      ) : (
        <>
          <dl className={styles.stats}>
            <div className={styles.stat}><dt>People</dt><dd>{people.length}</dd></div>
            <div className={styles.stat}><dt>Learners</dt><dd>{count("learner")}</dd></div>
            <div className={styles.stat}><dt>Instructors</dt><dd>{count("instructor")}</dd></div>
            <div className={styles.stat}><dt>Admins</dt><dd>{count("admin")}</dd></div>
            <div className={styles.stat}><dt>Disabled accounts</dt><dd>{disabled}</dd></div>
          </dl>
          <div className={styles.section}>
            <div role="region" aria-labelledby="people-table-heading" tabIndex={0} className={styles.scroll}>
              <h2 id="people-table-heading" className={styles.visuallyHidden}>People</h2>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th scope="col">Name</th>
                    <th scope="col">Signs in with</th>
                    <th scope="col">Roles</th>
                    <th scope="col">Account</th>
                    <th scope="col">Manage</th>
                  </tr>
                </thead>
                <tbody>
                  {people.map((m) => (
                    <tr key={m.id}>
                      <td>
                        <span className={ps.nameCell}>
                          <span className={ps.avatar} aria-hidden="true">{initialsOf(m.displayName)}</span>
                          <span>{m.displayName}</span>
                        </span>
                      </td>
                      <td>{m.email ?? m.username ?? "Not set"}</td>
                      <td>
                        <ul className={ps.chips}>
                          {m.roles.map((r) => (
                            <li key={r} className={ps.chip}>{labelOf(r)}</li>
                          ))}
                        </ul>
                      </td>
                      <td>
                        <StatusChip
                          tone={m.status === "disabled" ? "new" : "done"}
                          icon={m.status === "disabled" ? Ban : undefined}
                        >
                          {accountStatusLabel(m.status)}
                        </StatusChip>
                      </td>
                      <td>
                        {m.id === user.id ? (
                          <span className={ps.you}>This is your account</span>
                        ) : (
                          <Link className={ps.manage} href={`/admin/people/${m.id}`}>
                            Manage<span className={styles.visuallyHidden}> {m.displayName}</span>
                          </Link>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}