import type { Metadata } from "next";
import AccessNotice from "@/components/ui/AccessNotice";
import Link from "next/link";
import { redirect } from "next/navigation";
import styles from "@/app/admin/admin.module.css";
import PageNotice from "@/components/auth/PageNotice";
import Breadcrumb from "@/components/learner/Breadcrumb";
import { accountStatusLabel, roleList } from "@/lib/people";
import { getPeople } from "@/lib/people.server";
import { getCurrentUser } from "@/lib/session";
export const metadata: Metadata = { title: "People, roles and access" };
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
  const disabled = result.ok ? result.data.filter((m) => m.status === "disabled").length : 0;
  return (
    <div className="page-wide">
      {notice === "not_found" ? <PageNotice message="That person was not found." /> : null}
      <Breadcrumb items={[{ label: "Manage your organisation", href: "/admin" }, { label: "People" }]} />
      <h1>People, roles and access</h1>
      <p>
        Change what a person can do, or stop an account from signing in. Nothing is deleted: a disabled
        person keeps their progress and certificates, and you can enable the account again.
      </p>
      {!result.ok ? (
        <p>We could not load the people list. Please try again later.</p>
      ) : result.data.length === 0 ? (
        <p>There is nobody in your organisation yet.</p>
      ) : (
        <div className={styles.section}>
          <p>
            {result.data.length} {result.data.length === 1 ? "person" : "people"}
            {disabled > 0 ? `, ${disabled} with a disabled account` : ""}.
          </p>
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
                {result.data.map((m) => (
                  <tr key={m.id}>
                    <td>{m.displayName}</td>
                    <td>{m.email ?? m.username ?? "Not set"}</td>
                    <td>{roleList(m.roles)}</td>
                    <td>{accountStatusLabel(m.status)}</td>
                    <td>
                      {m.id === user.id ? (
                        "This is your account"
                      ) : (
                        <Link href={`/admin/people/${m.id}`}>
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
      )}
    </div>
  );
}