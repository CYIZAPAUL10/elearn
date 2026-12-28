import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getEditorCsrfToken } from "@/app/actions/editor";
import styles from "@/app/studio/studio.module.css";
import Breadcrumb from "@/components/learner/Breadcrumb";
import LoadError from "@/components/learner/LoadError";
import NoAccess from "@/components/studio/NoAccess";
import QuizEditor from "@/components/studio/QuizEditor";
import { isUuid } from "@/lib/learning";
import { getCurrentUser } from "@/lib/session";
import { getStudioCourse } from "@/lib/studio";
import { isStaff } from "@/lib/studio-types";

type Props = { params: Promise<{ courseId: string; moduleId: string }> };

export const metadata: Metadata = { title: "Edit quiz | Course studio" };

export default async function QuizPage({ params }: Props) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!isStaff(user.roles)) return <NoAccess />;

  const { courseId, moduleId } = await params;
  if (!isUuid(courseId) || !isUuid(moduleId)) notFound();

  const [result, csrfToken] = await Promise.all([getStudioCourse(courseId), getEditorCsrfToken()]);
  if (!result.ok) {
    if (result.status === 401) redirect("/login");
    if (result.status === 404) notFound();
    return <LoadError />;
  }
  if (!csrfToken) redirect("/login");

  const mod = result.data.modules.find((m) => m.id === moduleId);
  if (!mod) notFound();

  return (
    <div className="page-wide">
      <Breadcrumb
        items={[
          { label: "Course studio", href: "/studio" },
          { label: result.data.course.title, href: `/studio/courses/${courseId}` },
          { label: `Quiz for ${mod.title}` },
        ]}
      />
      <header className={styles.head}>
        <div className={styles.headText}>
          <h1>Quiz for module: {mod.title}</h1>
        </div>
      </header>
      <QuizEditor courseId={courseId} moduleId={moduleId} csrfToken={csrfToken} />
    </div>
  );
}
