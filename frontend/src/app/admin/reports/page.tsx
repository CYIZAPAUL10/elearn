import type { Metadata } from "next";
import AccessNotice from "@/components/ui/AccessNotice";
import Link from "next/link";
import { redirect } from "next/navigation";
import styles from "@/app/admin/admin.module.css";
import Breadcrumb from "@/components/learner/Breadcrumb";
import { getOrgReport } from "@/lib/reports.server";
import { getCurrentUser } from "@/lib/session";
import { STATE_LABEL } from "@/lib/studio-types";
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
  return (
    <div className="page-wide">
      <Breadcrumb items={[{ label: "Manage your organisation", href: "/admin" }, { label: "Reports" }]} />
      <h1>Progress and completion reports</h1>
      <p>
        These figures count people who are enrolled now. A person has completed a course when they have finished
        every required lesson and passed every required quiz.
      </p>
      {!result.ok ? (
        <p>We could not load the reports. Please try again later.</p>
      ) : result.data.courses.length === 0 ? (
        <p>Your organisation has no courses yet.</p>
      ) : (
        <>
          <p>{result.data.learnersEnrolled} {result.data.learnersEnrolled === 1 ? "person is" : "people are"} enrolled in at least one course.</p>
          {result.data.truncated ? <p>There are more enrolments than can be shown here. The figures cover the first 5,000.</p> : null}
          <div className={styles.section}>
            <div role="region" aria-labelledby="courses-heading" tabIndex={0} className={styles.scroll}>
              <h2 id="courses-heading" className={styles.visuallyHidden}>Courses</h2>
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
                  {result.data.courses.map((c) => (
                    <tr key={c.id}>
                      <td>{c.title}</td>
                      <td>{STATE_LABEL[c.state]}</td>
                      <td>{c.enrolled}</td>
                      <td>{c.notStarted}</td>
                      <td>{c.inProgress}</td>
                      <td>{c.completed}</td>
                      <td>
                        <Link href={`/reports/${c.id}`}>
                          View report<span className={styles.visuallyHidden}> for {c.title}</span>
                        </Link>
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