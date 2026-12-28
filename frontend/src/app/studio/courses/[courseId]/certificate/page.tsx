import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getEditorCsrfToken } from "@/app/actions/editor";
import styles from "@/app/studio/studio.module.css";
import Breadcrumb from "@/components/learner/Breadcrumb";
import LoadError from "@/components/learner/LoadError";
import CertificateDesigner from "@/components/studio/CertificateDesigner";
import NoAccess from "@/components/studio/NoAccess";
import { isUuid } from "@/lib/learning";
import { getCurrentUser, getOrganization } from "@/lib/session";
import { getStudioCourse } from "@/lib/studio";
import { isStaff } from "@/lib/studio-types";
type Props = { params: Promise<{ courseId: string }> };
export const metadata: Metadata = { title: "Certificate design | Course studio", robots: { index: false } };
export default async function CertificateDesignPage({ params }: Props) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!isStaff(user.roles)) return <NoAccess />;
  const { courseId } = await params;
  if (!isUuid(courseId)) notFound();
  const [result, csrfToken, org] = await Promise.all([getStudioCourse(courseId), getEditorCsrfToken(), getOrganization()]);
  if (!result.ok) {
    if (result.status === 401) redirect("/login");
    if (result.status === 404) notFound();
    return <LoadError />;
  }
  if (!csrfToken) redirect("/login");
  const course = result.data.course;
  return (
    <div className="page-wide">
      <Breadcrumb
        items={[
          { label: "Course studio", href: "/studio" },
          { label: course.title, href: `/studio/courses/${courseId}` },
          { label: "Certificate design" },
        ]}
      />
      <header className={styles.head}>
        <div className={styles.headText}>
          <h1>Certificate design: {course.title}</h1>
          <p>
            Choose how the certificate looks. A design applies to certificates issued from now on. Certificates already
            issued keep the design they were issued with.
          </p>
        </div>
      </header>
      <CertificateDesigner
        courseId={courseId}
        courseTitle={course.title}
        organizationName={org?.name ?? "Your organisation"}
        csrfToken={csrfToken}
      />
      <p>
        <Link href={`/studio/courses/${courseId}`}>Back to the course</Link>
      </p>
    </div>
  );
}
