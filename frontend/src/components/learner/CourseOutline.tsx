import Link from "next/link";
import { statusLabel, type OutlineModule } from "@/lib/learning";
import { QUIZ_STATUS_LABEL } from "@/lib/quiz/labels";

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
        <summary>Course outline</summary>
        <div className="outline-body">
          <ul>
            {modules.map((m) => (
              <li key={m.id}>
                <span className="outline-module">{m.title}</span>
                {m.lessons.length > 0 ? (
                  <ol>
                    {m.lessons.map((l) => (
                      <li key={l.id}>
                        <Link
                          href={`/courses/${courseId}/lessons/${l.id}`}
                          prefetch={false}
                          aria-current={l.id === currentLessonId ? "page" : undefined}
                        >
                          {l.title}
                        </Link>{" "}
                        <span className="lesson-status">({statusLabel(l.status)})</span>
                      </li>
                    ))}
                  </ol>
                ) : null}
                {m.quiz ? (
                  <p>
                    <Link href={`/courses/${courseId}/modules/${m.id}/quiz`} prefetch={false}>
                      Quiz: {m.quiz.title}
                    </Link>{" "}
                    <span className="lesson-status">
                      ({QUIZ_STATUS_LABEL[m.quiz.status]}
                      {m.quiz.required ? "" : ", optional"})
                    </span>
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      </details>
    </nav>
  );
}