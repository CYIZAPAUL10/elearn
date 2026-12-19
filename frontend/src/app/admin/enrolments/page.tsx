import type { Metadata } from "next";
import AccessNotice from "@/components/ui/AccessNotice";
import Link from "next/link";
import { redirect } from "next/navigation";
import Breadcrumb from "@/components/learner/Breadcrumb";
import AdminHeader from "@/components/admin/AdminHeader";
import StatusChip from "@/components/ui/StatusChip";
import { getCurrentUser } from "@/lib/session";
import { getStudioCourses } from "@/lib/studio";
import { STATE_LABEL } from "@/lib/studio-types";
import styles from "../admin.module.css";
export const metadata: Metadata = { title: "Enrol people in courses" };
export default async function EnrolmentsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!user.roles.includes("admin")) {
    return (
      <AccessNotice>This page is for organisation admins. Ask your organisation if you need access.</AccessNotice>
    );
  }
  const result = await getStudioCourses();
  return (
    <div className="page-wide">
      <Breadcrumb items={[{ label: "Manage your organisation", href: "/admin" }, { label: "Enrol people in courses" }]} />
      <AdminHeader kind="enrol">Enrol people in courses</AdminHeader>
      <p>Choose a course to enrol people in it, or to withdraw them. Withdrawing keeps a person&apos;s progress.</p>
      {!result.ok ? (
        <p>We could not load the courses. Please try again later.</p>
      ) : result.data.courses.length === 0 ? (
        <p>Your organisation has no courses yet.</p>
      ) : (
        <div className={styles.section}>
          <div role="region" aria-labelledby="courses-heading" tabIndex={0} className={styles.scroll}>
            <h2 id="courses-heading" className={styles.visuallyHidden}>Courses</h2>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Course</th>
                  <th scope="col">State</th>
                  <th scope="col">Action</th>
                </tr>
              </thead>
              <tbody>
                {result.data.courses.map((c) => (
                  <tr key={c.id}>
                    <td>{c.title}</td>
                    <td><StatusChip tone={c.state === "published" ? "done" : "new"}>{STATE_LABEL[c.state]}</StatusChip></td>
                    <td>
                      <Link href={`/admin/enrolments/${c.id}`}>
                        Manage enrolment<span className={styles.visuallyHidden}> for {c.title}</span>
                      </Link>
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