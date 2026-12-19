import type { Metadata } from "next";
import AccessNotice from "@/components/ui/AccessNotice";
import { redirect } from "next/navigation";
import styles from "@/app/admin/admin.module.css";
import Breadcrumb from "@/components/learner/Breadcrumb";
import AdminHeader from "@/components/admin/AdminHeader";
import { countLabel } from "@/lib/at";
import { getAtSummary } from "@/lib/at.server";
import { getCurrentUser } from "@/lib/session";

export const metadata: Metadata = { title: "Assistive technology totals" };

export default async function AtTotalsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!user.roles.includes("admin")) {
    return (
      <AccessNotice>This page is for organisation admins. Ask your organisation if you need access.</AccessNotice>
    );
  }

  const result = await getAtSummary();
  if (!result.ok && result.status === 401) redirect("/login");

  return (
    <>
      <Breadcrumb items={[{ label: "Manage your organisation", href: "/admin" }, { label: "Assistive technology" }]} />
      <AdminHeader kind="at">Assistive technology totals</AdminHeader>
      {!result.ok ? (
        <p>
          {result.status === 404
            ? "This feature is not switched on."
            : "We could not load the totals. Please try again later."}
        </p>
      ) : (
        <>
          <p>
            Learners can choose to share which assistive technology they use. You see totals only. Names and
            individual choices are never shown, and any number below {result.data.min} is hidden.
          </p>
          {result.data.total === null ? (
            <p>Fewer than {result.data.min} people have shared so far, so no totals are shown yet.</p>
          ) : (
            <>
              <p>{result.data.total} people have shared their choices.</p>
              <div role="region" aria-labelledby="at-heading" tabIndex={0} className={styles.scroll}>
                <h2 id="at-heading" className={styles.visuallyHidden}>Totals by option</h2>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th scope="col">Assistive technology</th>
                      <th scope="col">People</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.data.options.map((o) => (
                      <tr key={o.id}>
                        <td>{o.label}</td>
                        <td>{countLabel(o.count, result.data.min)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}
    </>
  );
}