import Link from "next/link";
import { statusLabel, type OutlineModule } from "@/lib/learning";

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
              </li>
            ))}
          </ul>
        </div>
      </details>
    </nav>
  );
}