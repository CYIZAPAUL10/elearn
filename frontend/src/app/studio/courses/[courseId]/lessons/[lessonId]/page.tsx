import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getEditorCsrfToken } from "@/app/actions/editor";
import Breadcrumb from "@/components/learner/Breadcrumb";
import LoadError from "@/components/learner/LoadError";
import LessonEditor from "@/components/editor/LessonEditor";
import NoAccess from "@/components/studio/NoAccess";
import { isUuid } from "@/lib/learning";
import { getCurrentUser } from "@/lib/session";
import { getEditableLesson, getStudioCourse } from "@/lib/studio";
import { isStaff } from "@/lib/studio-types";
import { headers } from "next/headers";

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
      <h1>Edit lesson</h1>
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