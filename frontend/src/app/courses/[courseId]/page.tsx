import type { Metadata } from "next";
import { ArrowRight, Award, BookOpen, ChevronDown, CircleHelp, Clock, Layers } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import Breadcrumb from "@/components/learner/Breadcrumb";
import CourseAside from "@/components/learner/CourseAside";
import LoadError from "@/components/learner/LoadError";
import OutcomeText from "@/components/learner/OutcomeText";
import styles from "@/components/learner/CoursePage.module.css";
import Icon from "@/components/ui/Icon";
import ProgressBar from "@/components/ui/ProgressBar";
import StatusChip from "@/components/ui/StatusChip";
import { getCourseView, isUuid, statusLabel } from "@/lib/learning";
import { durationLabel, lessonsLabel } from "@/lib/public-courses-format";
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
  const numberOf = new Map(lessons.map((l, i) => [l.id, i + 1]));
  const upNext =
    lessons.find((l) => l.status === "in_progress") ??
    lessons.find((l) => l.status === "not_started");
  // Only the module to continue with is open, so a long course stays short. Small courses show everything.
  const openModule = modules.find((m) => m.lessons.some((l) => l.id === upNext?.id)) ?? modules[0];
  const isOpen = (id: string) => modules.length <= 3 || id === openModule?.id;
  const time = durationLabel(course.estimatedMinutes);
  const quizzes = modules.filter((m) => m.quiz).length;
  const caption =
    progress.requiredLessons > 0
      ? `${progress.percent}% complete, ${progress.completedRequired} of ${progress.requiredLessons} required lessons`
      : "No required lessons";
  return (
    <div className="page-wide">
      <Breadcrumb items={[{ label: "Dashboard", href: "/dashboard" }, { label: course.title }]} />
      <header className={styles.hero}>
        <h1 className={styles.title}>{course.title}</h1>
        {course.description ? <p className={styles.description}>{course.description}</p> : null}
        <ul className={styles.meta}>
          {time ? (
            <li className={styles.metaItem}>
              <Icon icon={Clock} />
              {time}
            </li>
          ) : null}
          <li className={styles.metaItem}>
            <Icon icon={BookOpen} />
            {lessonsLabel(lessons.length)}
          </li>
          <li className={styles.metaItem}>
            <Icon icon={Layers} />
            {modules.length} {modules.length === 1 ? "module" : "modules"}
          </li>
          {quizzes > 0 ? (
            <li className={styles.metaItem}>
              <Icon icon={CircleHelp} />
              {quizzes} {quizzes === 1 ? "quiz" : "quizzes"}
            </li>
          ) : null}
        </ul>
        <div className={styles.heroProgress}>
          <ProgressBar inverse label={`${course.title} progress`} percent={progress.percent} caption={caption} />
        </div>
        {completion.complete ? (
          <p className={styles.heroNote}>
            You have completed this course.
            {completion.certificateId
              ? null
              : " Your certificate is being prepared. Reload this page in a minute to see it."}
          </p>
        ) : lessons.length === 0 ? (
          <p className={styles.heroNote}>This course has no lessons yet.</p>
        ) : !upNext ? (
          <p className={styles.heroNote}>
            You have finished all the lessons. Pass the required quizzes to complete the course.
          </p>
        ) : null}
        {upNext || completion.certificateId ? (
          <div className={styles.heroActions}>
            {completion.certificateId ? (
              <Link className={styles.cta} href={`/certificates/${completion.certificateId}`} prefetch={false}>
                <Icon icon={Award} />
                View your certificate
              </Link>
            ) : null}
            {upNext ? (
              <Link className={styles.cta} href={`/courses/${course.id}/lessons/${upNext.id}`} prefetch={false}>
                Continue with {upNext.title}
                <Icon icon={ArrowRight} />
              </Link>
            ) : null}
          </div>
        ) : null}
      </header>
      <div className={styles.layout}>
        <div className={styles.content}>
          {course.learningOutcome ? (
            <section className={styles.panel} aria-labelledby="outcome-heading">
              <h2 id="outcome-heading">What you will learn</h2>
              <OutcomeText text={course.learningOutcome} />
            </section>
          ) : null}
          <section aria-labelledby="lessons-heading" className={styles.curriculum}>
            <h2 id="lessons-heading">Lessons</h2>
            {modules.map((m, mi) => {
              const finished = m.lessons.filter((l) => l.status === "complete").length;
              return (
                <details key={m.id} className={styles.module} open={isOpen(m.id)}>
                  <summary className={styles.moduleHead}>
                    <h3 className={styles.moduleTitle}>
                      Module {mi + 1}: {m.title}
                    </h3>
                    <span className={styles.moduleCount}>
                      {finished} of {lessonsLabel(m.lessons.length)} completed
                    </span>
                    <Icon icon={ChevronDown} className={styles.chevron} />
                  </summary>
                  {m.lessons.length > 0 ? (
                    <ol className={styles.lessons} role="list">
                      {m.lessons.map((l) => (
                        <li key={l.id} className={styles.row}>
                          <span className={styles.num} aria-hidden="true">{numberOf.get(l.id)}</span>
                          <Link className={styles.lessonLink} href={`/courses/${course.id}/lessons/${l.id}`} prefetch={false}>
                            {l.title}
                          </Link>
                          <StatusChip tone={lessonTone(l.status)}>
                            {statusLabel(l.status)}
                            {l.required ? "" : ", optional"}
                          </StatusChip>
                        </li>
                      ))}
                    </ol>
                  ) : null}
                  {m.quiz ? (
                    <div className={`${styles.row} ${styles.quizRow}`}>
                      <span className={styles.num} aria-hidden="true">
                        <Icon icon={CircleHelp} />
                      </span>
                      <Link className={styles.lessonLink} href={`/courses/${course.id}/modules/${m.id}/quiz`} prefetch={false}>
                        Quiz: {m.quiz.title}
                      </Link>
                      <StatusChip tone={quizTone(m.quiz.status)}>
                        {QUIZ_STATUS_LABEL[m.quiz.status]}
                        {m.quiz.required ? "" : ", optional"}
                      </StatusChip>
                    </div>
                  ) : null}
                </details>
              );
            })}
          </section>
        </div>
        <CourseAside courseId={course.id} coverUrl={course.coverUrl}>
          <h2>This course includes</h2>
          <ul className={styles.facts}>
            {time ? (
              <li>
                <Icon icon={Clock} />
                About {time} of learning
              </li>
            ) : null}
            <li>
              <Icon icon={BookOpen} />
              {lessonsLabel(lessons.length)} you can repeat at any time
            </li>
            {quizzes > 0 ? (
              <li>
                <Icon icon={CircleHelp} />
                {quizzes} {quizzes === 1 ? "quiz" : "quizzes"} to check what you learned
              </li>
            ) : null}
          </ul>
        </CourseAside>
      </div>
    </div>
  );
}
