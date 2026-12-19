import type { Metadata } from "next";
import AccessNotice from "@/components/ui/AccessNotice";
import { notFound, redirect } from "next/navigation";
import { withdrawAction } from "@/app/actions/enrolment";
import EnrolForm, { type Candidate } from "@/components/admin/EnrolForm";
import PageNotice from "@/components/auth/PageNotice";
import Breadcrumb from "@/components/learner/Breadcrumb";
import AdminHeader from "@/components/admin/AdminHeader";
import StatusChip from "@/components/ui/StatusChip";
import LoadError from "@/components/learner/LoadError";
import UrlNotice from "@/components/ui/UrlNotice";
import { isUuid } from "@/lib/learning";
import { getCurrentUser } from "@/lib/session";
import { getEnrollments, getMembers, getStudioCourse } from "@/lib/studio";
import { STATE_LABEL } from "@/lib/studio-types";
import styles from "../../admin.module.css";

export const metadata: Metadata = { title: "Enrolment" };

type Props = {
  params: Promise<{ courseId: string }>;
  searchParams: Promise<{ notice?: string }>;
};

const date = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export default async function CourseEnrolmentPage({ params, searchParams }: Props) {
  const { courseId } = await params;
  const { notice } = await searchParams;
  if (!isUuid(courseId)) notFound();
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!user.roles.includes("admin")) {
    return (
      <AccessNotice>This page is for organisation admins. Ask your organisation if you need access.</AccessNotice>
    );
  }

  const [courseResult, enrolments, members] = await Promise.all([
    getStudioCourse(courseId),
    getEnrollments(courseId),
    getMembers(),
  ]);
  if (!courseResult.ok) {
    if (courseResult.status === 401) redirect("/login");
    if (courseResult.status === 404) notFound();
    return <LoadError />;
  }
  const course = courseResult.data.course;

  const rows = enrolments.ok ? enrolments.data.enrollments : [];
  const active = rows.filter((e) => e.status === "active");
  const activeIds = new Set(active.map((e) => e.user.id));
  const withdrawnIds = new Set(rows.filter((e) => e.status !== "active").map((e) => e.user.id));
  const candidates: Candidate[] = members.ok
    ? members.data.members
        .filter((m) => !activeIds.has(m.id))
        .map((m) => ({
          id: m.id,
          name: m.displayName,
          signIn: m.email ?? m.username ?? "no sign-in name",
          withdrawn: withdrawnIds.has(m.id),
        }))
    : [];

  return (
    <div className="page-wide">
      <Breadcrumb
        items={[
          { label: "Manage your organisation", href: "/admin" },
          { label: "Enrol people in courses", href: "/admin/enrolments" },
          { label: course.title },
        ]}
      />
      <AdminHeader kind="enrol">Enrolment: {course.title}</AdminHeader>
      {notice === "withdrawn" ? (
        <UrlNotice message="The person was withdrawn. Their progress is kept, and you can enrol them again." />
      ) : null}
      {notice === "withdraw_failed" ? (
        <PageNotice message="The person could not be withdrawn. They may already have been withdrawn." />
      ) : null}
      <p>
        Course state: {STATE_LABEL[course.state]}. {active.length} {active.length === 1 ? "person is" : "people are"} enrolled.
      </p>

      <section aria-labelledby="enrolled-heading" className={styles.section}>
        <h2 id="enrolled-heading">People enrolled</h2>
        {!enrolments.ok ? (
          <p>We could not load the enrolments. Please try again later.</p>
        ) : rows.length === 0 ? (
          <p>Nobody is enrolled in this course yet.</p>
        ) : (
          <div role="region" aria-labelledby="enrolled-heading" tabIndex={0} className={styles.scroll}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Signs in with</th>
                  <th scope="col">Status</th>
                  <th scope="col">Enrolled on</th>
                  <th scope="col">Withdraw</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((e) => (
                  <tr key={e.id}>
                    <td>{e.user.displayName}</td>
                    <td>{e.user.email ?? e.user.username ?? "Not set"}</td>
                    <td><StatusChip tone={e.status === "active" ? "done" : "new"}>{e.status === "active" ? "Enrolled" : "Withdrawn"}</StatusChip></td>
                    <td>{date(e.enrolledAt)}</td>
                    <td>
                      {e.status === "active" ? (
                        <form action={withdrawAction}>
                          <input type="hidden" name="courseId" value={course.id} />
                          <input type="hidden" name="userId" value={e.user.id} />
                          <button type="submit" className={styles.linkButton}>
                            Withdraw<span className={styles.visuallyHidden}> {e.user.displayName}</span>
                          </button>
                        </form>
                      ) : (
                        <>
                          <span aria-hidden="true">{"\u2014"}</span>
                          <span className={styles.visuallyHidden}>Not available</span>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p>Withdrawing a person takes the course away from them but keeps their progress and certificate.</p>
      </section>

      <section aria-labelledby="enrol-heading" className={styles.section}>
        <h2 id="enrol-heading">Enrol people</h2>
        {course.state === "archived" ? (
          <p>This course is archived, so nobody new can be enrolled in it.</p>
        ) : !members.ok ? (
          <p>We could not load the people in your organisation. Please try again later.</p>
        ) : (
          <EnrolForm courseId={course.id} candidates={candidates} />
        )}
      </section>
    </div>
  );
}