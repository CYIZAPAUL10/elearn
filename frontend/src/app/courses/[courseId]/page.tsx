import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import Breadcrumb from "@/components/learner/Breadcrumb";
import LoadError from "@/components/learner/LoadError";
import ProgressSummary from "@/components/learner/ProgressSummary";
import { getCourseView, isUuid, statusLabel } from "@/lib/learning";
import { QUIZ_STATUS_LABEL } from "@/lib/quiz/labels";

type Props = { params: Promise<{ courseId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { courseId } = await params;
  if (!isUuid(courseId)) return { title: "Course not found" };
  const result = await getCourseView(courseId);
  return { title: result.ok ? result.data.course.title : "Course" };
}

export default async function CoursePage({ params }: Props) {
  const { courseId } = await params;
  if (!isUuid(courseId)) notFound();

  const result = await getCourseView(courseId);
  if (!result.ok) {
    if (result.status === 401) redirect("/login");
    if (result.status === 404) notFound();
    return <LoadError />;
  }

  const { course, modules, progress, completion } = result.data;
  const lessons = modules.flatMap((m) => m.lessons);
  const upNext =
    lessons.find((l) => l.status === "in_progress") ??
    lessons.find((l) => l.status === "not_started");

  return (
    <>
      <Breadcrumb items={[{ label: "Dashboard", href: "/dashboard" }, { label: course.title }]} />
      <h1>{course.title}</h1>
      {course.description ? <p>{course.description}</p> : null}

      {course.learningOutcome ? (
        <section aria-labelledby="outcome-heading">
          <h2 id="outcome-heading">What you will learn</h2>
          <p>{course.learningOutcome}</p>
        </section>
      ) : null}

      <section aria-labelledby="progress-heading">
        <h2 id="progress-heading">Your progress</h2>
        <ProgressSummary
          title={course.title}
          completed={progress.completedRequired}
          required={progress.requiredLessons}
          percent={progress.percent}
        />
                {upNext ? (
          <p>
            <Link href={`/courses/${course.id}/lessons/${upNext.id}`} prefetch={false}>
              Continue with {upNext.title}
            </Link>
          </p>
        ) : null}
        {completion.complete ? (
          <p>
            You have completed this course.{" "}
            {completion.certificateId ? (
              <Link href={`/certificates/${completion.certificateId}`} prefetch={false}>
                View your certificate
              </Link>
            ) : (
              "Your certificate is being prepared. Reload this page in a minute to see it."
            )}
          </p>
        ) : lessons.length === 0 ? (
          <p>This course has no lessons yet.</p>
        ) : !upNext ? (
          <p>You have finished all the lessons. Pass the required quizzes to complete the course.</p>
        ) : null}
      </section>

      <section aria-labelledby="lessons-heading">
        <h2 id="lessons-heading">Lessons</h2>
               {modules.map((m) => (
          <section key={m.id} aria-labelledby={`module-${m.id}`}>
            <h3 id={`module-${m.id}`}>{m.title}</h3>
            {m.lessons.length > 0 ? (
              <ol className="lesson-list">
                {m.lessons.map((l) => (
                  <li key={l.id}>
                    <Link href={`/courses/${course.id}/lessons/${l.id}`} prefetch={false}>
                      {l.title}
                    </Link>{" "}
                    <span className="lesson-status">
                      ({statusLabel(l.status)}
                      {l.required ? "" : ", optional"})
                    </span>
                  </li>
                ))}
              </ol>
            ) : null}
            {m.quiz ? (
              <p>
                <Link href={`/courses/${course.id}/modules/${m.id}/quiz`} prefetch={false}>
                  Quiz: {m.quiz.title}
                </Link>{" "}
                <span className="lesson-status">
                  ({QUIZ_STATUS_LABEL[m.quiz.status]}
                  {m.quiz.required ? "" : ", optional"})
                </span>
              </p>
            ) : null}
          </section>
        ))}
      </section>
    </>
  );
}