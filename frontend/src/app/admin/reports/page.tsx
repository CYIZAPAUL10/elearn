import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import styles from "@/app/admin/admin.module.css";
import AdminHeader from "@/components/admin/AdminHeader";
import Breadcrumb from "@/components/learner/Breadcrumb";
import AccessNotice from "@/components/ui/AccessNotice";
import StatusChip from "@/components/ui/StatusChip";
import { getOrgReport } from "@/lib/reports.server";
import { getCurrentUser } from "@/lib/session";
import { STATE_LABEL } from "@/lib/studio-types";
import rs from "./reports.module.css";
export const metadata: Metadata = { title: "Progress and completion reports" };
export default async function ReportsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!user.roles.includes("admin")) {
    return (
      <AccessNotice>This page is for organisation admins. Ask your organisation if you need access.</AccessNotice>
    );
  }
  const result = await getOrgReport();
  if (!result.ok && result.status === 401) redirect("/login");
  const data = result.ok ? result.data : null;
  const completions = (data?.courses ?? []).reduce((n, c) => n + c.completed, 0);
  const inProgress = (data?.courses ?? []).reduce((n, c) => n + c.inProgress, 0);
  return (
    <div className="page-wide">
      <Breadcrumb items={[{ label: "Manage your organisation", href: "/admin" }, { label: "Reports" }]} />
      <AdminHeader kind="reports">Progress and completion reports</AdminHeader>
      <p>
        These figures count people who are enrolled now. A person has completed a course when they have finished
        every required lesson and passed every required quiz.
      </p>
      {!data ? (
        <p>We could not load the reports. Please try again later.</p>
      ) : data.courses.length === 0 ? (
        <p>Your organisation has no courses yet.</p>
      ) : (
        <>
          <dl className={styles.stats}>
            <div className={styles.stat}><dt>Courses</dt><dd>{data.courses.length}</dd></div>
            <div className={styles.stat}><dt>People enrolled</dt><dd>{data.learnersEnrolled}</dd></div>
            <div className={styles.stat}><dt>Course completions</dt><dd>{completions}</dd></div>
            <div className={styles.stat}><dt>In progress</dt><dd>{inProgress}</dd></div>
          </dl>
          {data.truncated ? <p>There are more enrolments than can be shown here. The figures cover the first 5,000.</p> : null}
          <section aria-labelledby="courses-heading" className={styles.section}>
            <h2 id="courses-heading">Courses</h2>
            <div role="region" aria-labelledby="courses-heading" tabIndex={0} className={styles.scroll}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th scope="col">Course</th>
                    <th scope="col">State</th>
                    <th scope="col">Enrolled</th>
                    <th scope="col">Not started</th>
                    <th scope="col">In progress</th>
                    <th scope="col">Completed</th>
                    <th scope="col">Report</th>
                  </tr>
                </thead>
                <tbody>
                  {data.courses.map((c) => (
                    <tr key={c.id}>
                      <td>{c.title}</td>
                      <td>
                        <StatusChip tone={c.state === "published" ? "done" : "new"}>{STATE_LABEL[c.state]}</StatusChip>
                      </td>
                      <td>{c.enrolled}</td>
                      <td>{c.notStarted}</td>
                      <td>{c.inProgress}</td>
                      <td>
                        {c.completed}
                        {c.enrolled > 0 ? (
                          <progress className={rs.bar} max={c.enrolled} value={c.completed} aria-hidden="true" />
                        ) : null}
                      </td>
                      <td>
                        <Link className={rs.reportLink} href={`/reports/${c.id}`}>
                          View report<span className={styles.visuallyHidden}> for {c.title}</span>
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}