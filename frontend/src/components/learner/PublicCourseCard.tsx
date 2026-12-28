import { BookOpen, Clock } from "lucide-react";
import Link from "next/link";
import Icon from "@/components/ui/Icon";
import type { PublicCourse } from "@/lib/public-courses";
import { durationLabel, lessonsLabel } from "@/lib/public-courses-format";
import { coverFor } from "./CourseCard";
import styles from "./PublicCourseCard.module.css";
export default function PublicCourseCard({ course: c }: { course: PublicCourse }) {
  const time = durationLabel(c.estimatedMinutes);
  // The picture is decoration: the title is right beside it, so it has an empty alt text.
  const cover = c.coverUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img className={styles.coverImg} src={c.coverUrl} alt="" width={800} height={450} loading="lazy" />
  ) : (
    <Icon icon={coverFor(c.id)} className={styles.coverIcon} />
  );
  return (
    <li className={styles.card}>
      <div className={styles.cover} aria-hidden="true">
        {cover}
      </div>
      <div className={styles.body}>
        <h3 className={styles.title}>{c.title}</h3>
        <ul className={styles.stats}>
          {time ? (
            <li className={styles.stat}>
              <Icon icon={Clock} />
              {time}
            </li>
          ) : null}
          <li className={styles.stat}>
            <Icon icon={BookOpen} />
            {lessonsLabel(c.lessonCount)}
          </li>
        </ul>
        {c.description ? <p className={styles.description}>{c.description}</p> : null}
        <Link className={styles.view} href={`/catalog/${c.id}`} prefetch={false}>
          View course<span className="visually-hidden">: {c.title}</span>
        </Link>
      </div>
    </li>
  );
}
