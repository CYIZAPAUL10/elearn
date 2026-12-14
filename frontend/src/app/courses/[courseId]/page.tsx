import type { Metadata } from "next";
import { ArrowRight, ListChecks } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import Breadcrumb from "@/components/learner/Breadcrumb";
import LoadError from "@/components/learner/LoadError";
import styles from "@/components/learner/CoursePage.module.css";
import Icon from "@/components/ui/Icon";
import ProgressBar from "@/components/ui/ProgressBar";
import StatusChip from "@/components/ui/StatusChip";
import { getCourseView, isUuid, statusLabel } from "@/lib/learning";
import { QUIZ_STATUS_LABEL } from "@/lib/quiz/labels";
type Props = { params: Promise<{ courseId: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { courseId } = await params;
  if (!isUuid(courseId)) return { title: "Course not found" };
  const result = await getCourseView(courseId);
  return { title: result.ok ? result.data.course.title : "Course" };
}
function lessonTone(status: string) {
  return status === "complete" ? "done" : status === "in_progress" ? "progress" : "new";
}
function quizTone(status: string) {
  return status === "passed" ? "done" : status === "in_progress" ? "progress" : "new";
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
  const caption =
    progress.requiredLessons > 0
      ? `${progress.percent}% complete, ${progress.completedRequired} of ${progress.requiredLessons} required lessons`
      : "No required lessons";
  return (
    <div className="page-wide">
      <div className={styles.stack}>
        <Breadcrumb items={[{ label: "Dashboard", href: "/dashboard" }, { label: course.title }]} />
        <h1 className={styles.title}>{course.title}</h1>
        {course.description ? <p className={styles.description}>{course.description}</p> : null}
        {course.learningOutcome ? (
          <section className={styles.panel} aria-labelledby="outcome-heading">
            <h2 id="outcome-heading">What you will learn</h2>
            <p>{course.learningOutcome}</p>
          </section>
        ) : null}
        <section className={styles.panel} aria-labelledby="progress-heading">
          <h2 id="progress-heading">Your progress</h2>
          <ProgressBar label={`${course.title} progress`} percent={progress.percent} caption={caption} />
          {upNext ? (
            <Link className={styles.cta} href={`/courses/${course.id}/lessons/${upNext.id}`} prefetch={false}>
              Continue with {upNext.title}
              <Icon icon={ArrowRight} />
            </Link>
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
          <h2 id="lessons-heading" className={styles.sectionTitle}>
            Lessons
          </h2>
          {modules.map((m) => (
            <section key={m.id} className={styles.module} aria-labelledby={`module-${m.id}`}>
              <h3 id={`module-${m.id}`}>{m.title}</h3>
              {m.lessons.length > 0 ? (
                <ol className={styles.lessons}>
                  {m.lessons.map((l) => (
                    <li key={l.id}>
                      <div className={styles.row}>
                        <Link href={`/courses/${course.id}/lessons/${l.id}`} prefetch={false}>
                          {l.title}
                        </Link>
                        <StatusChip tone={lessonTone(l.status)}>
                          {statusLabel(l.status)}
                          {l.required ? "" : ", optional"}
                        </StatusChip>
                      </div>
                    </li>
                  ))}
                </ol>
              ) : null}
              {m.quiz ? (
                <div className={`${styles.row} ${styles.quizRow}`}>
                  <Link href={`/courses/${course.id}/modules/${m.id}/quiz`} prefetch={false}>
                    Quiz: {m.quiz.title}
                  </Link>
                  <StatusChip tone={quizTone(m.quiz.status)} icon={ListChecks}>
                    {QUIZ_STATUS_LABEL[m.quiz.status]}
                    {m.quiz.required ? "" : ", optional"}
                  </StatusChip>
                </div>
              ) : null}
            </section>
          ))}
        </section>
      </div>
    </div>
  );
}