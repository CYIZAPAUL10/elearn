import { ChevronDown, ListTree } from "lucide-react";
import Link from "next/link";
import Icon from "@/components/ui/Icon";
import StatusChip from "@/components/ui/StatusChip";
import { statusLabel, type OutlineModule } from "@/lib/learning";
import { QUIZ_STATUS_LABEL } from "@/lib/quiz/labels";
function lessonTone(status: string) {
  return status === "complete" ? "done" : status === "in_progress" ? "progress" : "new";
}
function quizTone(status: string) {
  return status === "passed" ? "done" : status === "in_progress" ? "progress" : "new";
}
export default function CourseOutline({
  courseId,
  modules,
  currentLessonId,
}: {
  courseId: string;
  modules: OutlineModule[];
  currentLessonId: string;
}) {
  return (
    <nav aria-label="Course outline">
      <details className="outline">
        <summary>
          <Icon icon={ListTree} />
          Course outline
          <Icon icon={ChevronDown} className="outline-chevron" />
        </summary>
        <div className="outline-body">
          <ul>
            {modules.map((m) => (
              <li key={m.id}>
                <span className="outline-module">{m.title}</span>
                {m.lessons.length > 0 ? (
                  <ol>
                    {m.lessons.map((l) => (
                      <li key={l.id}>
                        <div className="outline-row">
                          <Link
                            href={`/courses/${courseId}/lessons/${l.id}`}
                            prefetch={false}
                            aria-current={l.id === currentLessonId ? "page" : undefined}
                          >
                            {l.title}
                          </Link>
                          <StatusChip tone={lessonTone(l.status)}>{statusLabel(l.status)}</StatusChip>
                        </div>
                      </li>
                    ))}
                  </ol>
                ) : null}
                {m.quiz ? (
                  <div className="outline-row">
                    <Link href={`/courses/${courseId}/modules/${m.id}/quiz`} prefetch={false}>
                      Quiz: {m.quiz.title}
                    </Link>
                    <StatusChip tone={quizTone(m.quiz.status)}>
                      {QUIZ_STATUS_LABEL[m.quiz.status]}
                      {m.quiz.required ? "" : ", optional"}
                    </StatusChip>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      </details>
    </nav>
  );
}