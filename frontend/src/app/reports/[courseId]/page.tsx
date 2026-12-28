import type { Metadata } from "next";
import { Download } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import styles from "@/app/admin/admin.module.css";
import rs from "@/app/admin/reports/reports.module.css";
import AdminHeader from "@/components/admin/AdminHeader";
import LearnerTable from "@/components/admin/LearnerTable";
import PageNotice from "@/components/auth/PageNotice";
import Breadcrumb from "@/components/learner/Breadcrumb";
import LoadError from "@/components/learner/LoadError";
import AccessNotice from "@/components/ui/AccessNotice";
import Icon from "@/components/ui/Icon";
import { isUuid } from "@/lib/learning";
import { getCourseReport } from "@/lib/reports.server";
import { getCurrentUser } from "@/lib/session";
import { STATE_LABEL, isStaff } from "@/lib/studio-types";
export const metadata: Metadata = { title: "Course report", robots: { index: false } };
const EXPORT_NOTICES: Record<string, string> = {
  too_many: "This course has too many people to export at once.",
  busy: "You have exported several times in a row. Wait a minute and try again.",
  failed: "The file could not be created. Please try again.",
};
type Props = {
  params: Promise<{ courseId: string }>;
  searchParams: Promise<{ export?: string }>;
};
export default async function CourseReportPage({ params, searchParams }: Props) {
  const { courseId } = await params;
  const { export: exportCode } = await searchParams;
  if (!isUuid(courseId)) notFound();
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!isStaff(user.roles)) {
    return (
      <AccessNotice>This page is for instructors and organisation admins.</AccessNotice>
    );
  }
  const result = await getCourseReport(courseId);
  if (!result.ok) {
    if (result.status === 401) redirect("/login");
    if (result.status === 404) notFound();
    return <LoadError />;
  }
  const { course, summary, learners, truncated } = result.data;
  const isAdmin = user.roles.includes("admin");
  const exportMessage = exportCode && Object.hasOwn(EXPORT_NOTICES, exportCode) ? EXPORT_NOTICES[exportCode] : null;
  return (
    <div className="page-wide">
      {exportMessage ? <PageNotice message={exportMessage} /> : null}
      <Breadcrumb
        items={
          isAdmin
            ? [
                { label: "Manage your organisation", href: "/admin" },
                { label: "Reports", href: "/admin/reports" },
                { label: course.title },
              ]
            : [{ label: "Course studio", href: "/studio" }, { label: course.title }]
        }
      />
      <AdminHeader>Report: {course.title}</AdminHeader>
      <p className={styles.lead}>Course state: {STATE_LABEL[course.state]}.</p>
      <section aria-labelledby="summary-heading">
        <h2 id="summary-heading" className="visually-hidden">Summary</h2>
        <dl className={styles.stats}>
          <div className={styles.stat}><dt>Enrolled</dt><dd>{summary.enrolled}</dd></div>
          <div className={styles.stat}><dt>Not started</dt><dd>{summary.notStarted}</dd></div>
          <div className={styles.stat}><dt>In progress</dt><dd>{summary.inProgress}</dd></div>
          <div className={styles.stat}><dt>Completed</dt><dd>{summary.completed}</dd></div>
        </dl>
      </section>
      <section aria-labelledby="people-heading" className={styles.section}>
        <h2 id="people-heading">People</h2>
        {learners.length === 0 ? (
          <p>
            Nobody is enrolled in this course yet.{" "}
            {isAdmin ? <Link href={`/admin/enrolments/${course.id}`}>Enrol people</Link> : null}
          </p>
        ) : (
          <>
            {isAdmin ? (
              <p className={rs.export}>
                <a className={rs.download} href={`/reports/${course.id}/export`}>
                  <Icon icon={Download} />
                  Download this report as a CSV file
                </a>
                <span>It opens in Excel and Google Sheets.</span>
              </p>
            ) : null}
            {truncated ? <p>This course has more than 500 people enrolled. Only the first 500 are shown.</p> : null}
            <LearnerTable rows={learners} headingId="people-heading" />
          </>
        )}
      </section>
    </div>
  );
}
