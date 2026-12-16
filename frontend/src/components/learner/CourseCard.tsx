import { ArrowRight, BookOpen, Brain, Compass, Globe, Lightbulb, ListChecks, Puzzle } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import Icon from "@/components/ui/Icon";
import ProgressBar from "@/components/ui/ProgressBar";
import StatusChip from "@/components/ui/StatusChip";
import grid from "@/components/ui/CardGrid.module.css";
import styles from "./CourseCard.module.css";
export type CourseCardData = {
  id: string;
  title: string;
  description?: string | null;
  completedRequired: number;
  requiredLessons: number;
  percent: number;
  continueLessonId?: string | null;
  complete: boolean;
  totalLessons: number;
  coverUrl?: string | null;
};
const COVERS: LucideIcon[] = [BookOpen, Lightbulb, Compass, Puzzle, Brain, Globe];
/** Same course, same cover icon every time. Purely decorative. */
export function coverFor(id: string): LucideIcon {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return COVERS[h % COVERS.length];
}
export default function CourseCard({ course: c }: { course: CourseCardData }) {
  const finishedLessons = !c.complete && !c.continueLessonId && c.totalLessons > 0;
  const caption =
    c.requiredLessons > 0
      ? `${c.percent}% complete, ${c.completedRequired} of ${c.requiredLessons} required lessons`
      : "No required lessons";
  // The picture is decoration: the title is right below it, so it has an empty alt text.
  const picture = c.coverUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img className={styles.coverImg} src={c.coverUrl} alt="" width={800} height={450} loading="lazy" />
  ) : (
    <Icon icon={coverFor(c.id)} />
  );
  return (
    <li className={`${grid.card} ${styles.card}`}>
      <div className={c.coverUrl ? `${styles.cover} ${styles.hasImage}` : styles.cover} aria-hidden="true">
        {picture}
      </div>
      <div>
        {c.complete ? (
          <StatusChip tone="done">Complete</StatusChip>
        ) : finishedLessons ? (
          <StatusChip tone="progress" icon={ListChecks}>
            Quizzes to pass
          </StatusChip>
        ) : c.percent > 0 ? (
          <StatusChip tone="progress">In progress</StatusChip>
        ) : (
          <StatusChip tone="new">Not started</StatusChip>
        )}
      </div>
      <h3 className={styles.title}>
        <Link href={`/courses/${c.id}`} prefetch={false}>
          {c.title}
        </Link>
      </h3>
      {c.description ? <p className={styles.description}>{c.description}</p> : null}
      <div className={styles.bottom}>
        <ProgressBar label={`${c.title} progress`} percent={c.percent} caption={caption} />
        {c.complete ? <p className={styles.note}>You have completed this course.</p> : null}
        {finishedLessons ? (
          <p className={styles.note}>
            You have finished all the lessons. Pass the required quizzes to complete the course.
          </p>
        ) : null}
        {c.continueLessonId ? (
          <Link className={styles.cta} href={`/courses/${c.id}/lessons/${c.continueLessonId}`} prefetch={false}>
            Continue<span className="visually-hidden"> {c.title}</span>
            <Icon icon={ArrowRight} />
          </Link>
        ) : (
          <Link className={styles.cta} href={`/courses/${c.id}`} prefetch={false}>
            {c.complete ? "Review course" : "View course"}
            <span className="visually-hidden"> {c.title}</span>
            <Icon icon={ArrowRight} />
          </Link>
        )}
      </div>
    </li>
  );
}