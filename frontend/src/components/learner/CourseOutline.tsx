import { ChevronDown, CircleHelp } from "lucide-react";
import Link from "next/link";
import Icon from "@/components/ui/Icon";
import StatusChip from "@/components/ui/StatusChip";
import { statusLabel, type OutlineModule } from "@/lib/learning";
import { lessonsLabel } from "@/lib/public-courses-format";
import { QUIZ_STATUS_LABEL } from "@/lib/quiz/labels";
import styles from "./CourseOutline.module.css";
function lessonTone(status: string) {
  return status === "complete" ? "done" : status === "in_progress" ? "progress" : "new";
}
function quizTone(status: string) {
  return status === "passed" ? "done" : status === "in_progress" ? "progress" : "new";
}
/** The course contents beside a lesson. The module you are in is open; the others open on request. */
export default function CourseOutline({
  courseId,
  modules,
  currentLessonId,
  summary,
}: {
  courseId: string;
  modules: OutlineModule[];
  currentLessonId: string;
  summary: string;
}) {
  return (
    <nav aria-labelledby="outline-heading" className={styles.outline}>
      <div className={styles.head}>
        <h2 id="outline-heading">Course contents</h2>
        <p>{summary}</p>
      </div>
      {modules.map((m, i) => (
        <details key={m.id} className={styles.module} open={m.lessons.some((l) => l.id === currentLessonId)}>
          <summary className={styles.moduleHead}>
            <span className={styles.moduleTitle}>
              Module {i + 1}: {m.title}
            </span>
            <span className={styles.count}>{lessonsLabel(m.lessons.length)}</span>
            <Icon icon={ChevronDown} className={styles.chevron} />
          </summary>
          <ol className={styles.lessons} role="list">
            {m.lessons.map((l) => {
              const current = l.id === currentLessonId;
              return (
                <li key={l.id} className={current ? `${styles.row} ${styles.current}` : styles.row}>
                  <Link
                    href={`/courses/${courseId}/lessons/${l.id}`}
                    prefetch={false}
                    aria-current={current ? "page" : undefined}
                  >
                    {l.title}
                  </Link>
                  <StatusChip tone={lessonTone(l.status)}>{statusLabel(l.status)}</StatusChip>
                </li>
              );
            })}
            {m.quiz ? (
              <li className={styles.row}>
                <Link href={`/courses/${courseId}/modules/${m.id}/quiz`} prefetch={false}>
                  <Icon icon={CircleHelp} before />
                  Quiz: {m.quiz.title}
                </Link>
                <StatusChip tone={quizTone(m.quiz.status)}>
                  {QUIZ_STATUS_LABEL[m.quiz.status]}
                  {m.quiz.required ? "" : ", optional"}
                </StatusChip>
              </li>
            ) : null}
          </ol>
        </details>
      ))}
    </nav>
  );
}
