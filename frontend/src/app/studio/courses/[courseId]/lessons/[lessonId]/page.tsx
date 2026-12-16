import type { Metadata } from "next";
import { PencilLine } from "lucide-react";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getEditorCsrfToken } from "@/app/actions/editor";
import styles from "@/app/studio/studio.module.css";
import LessonEditor from "@/components/editor/LessonEditor";
import Breadcrumb from "@/components/learner/Breadcrumb";
import LoadError from "@/components/learner/LoadError";
import NoAccess from "@/components/studio/NoAccess";
import Icon from "@/components/ui/Icon";
import { isUuid } from "@/lib/learning";
import { getCurrentUser } from "@/lib/session";
import { getEditableLesson, getStudioCourse } from "@/lib/studio";
import { isStaff } from "@/lib/studio-types";
type Props = { params: Promise<{ courseId: string; lessonId: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { courseId, lessonId } = await params;
  if (!isUuid(courseId) || !isUuid(lessonId)) return { title: "Lesson not found" };
  const result = await getEditableLesson(courseId, lessonId);
  return { title: result.ok ? `Edit ${result.data.lesson.title} | Course studio` : "Edit lesson" };
}
export default async function EditLessonPage({ params }: Props) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!isStaff(user.roles)) return <NoAccess />;
  const { courseId, lessonId } = await params;
  if (!isUuid(courseId) || !isUuid(lessonId)) notFound();
  const [lessonResult, courseResult, csrfToken] = await Promise.all([
    getEditableLesson(courseId, lessonId),
    getStudioCourse(courseId),
    getEditorCsrfToken(),
  ]);
  if (!lessonResult.ok) {
    if (lessonResult.status === 401) redirect("/login");
    if (lessonResult.status === 404) notFound();
    return <LoadError />;
  }
  if (!csrfToken) redirect("/login");
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const { lesson } = lessonResult.data;
  const courseTitle = courseResult.ok ? courseResult.data.course.title : "Course";
  return (
    <div className="page-wide">
      <Breadcrumb
        items={[
          { label: "Course studio", href: "/studio" },
          { label: courseTitle, href: `/studio/courses/${courseId}` },
          { label: lesson.title },
        ]}
      />
      <header className={`${styles.hero} ${styles.heroCompact}`}>
        <div className={styles.heroText}>
          <p className={styles.eyebrow}>Course studio</p>
          <h1 className={styles.title}>Edit lesson</h1>
          <p className={styles.description}>{lesson.title}. Your changes are saved automatically.</p>
        </div>
        <Icon icon={PencilLine} className={styles.heroIcon} />
      </header>
      <LessonEditor
        courseId={courseId}
        lessonId={lessonId}
        csrfToken={csrfToken}
        initial={{ version: lesson.version, title: lesson.title, body: lesson.body }}
        nonce={nonce}
      />
    </div>
  );
}