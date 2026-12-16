import { BookOpen, Clock, LockOpen } from "lucide-react";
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
      <div className={c.coverUrl ? `${styles.cover} ${styles.hasImage}` : styles.cover} aria-hidden="true">
        {cover}
        <span className={styles.badge}>Course</span>
      </div>
      <div className={styles.body}>
        <p className={styles.org}>{c.organizationName}</p>
        <h3 className={styles.title}>
          <Link href={`/catalog/${c.id}`} prefetch={false}>
            {c.title}
          </Link>
        </h3>
        {c.description ? <p className={styles.description}>{c.description}</p> : null}
        <ul className={styles.stats}>
          <li className={styles.stat}>
            <Icon icon={BookOpen} />
            {lessonsLabel(c.lessonCount)}
          </li>
          {time ? (
            <li className={styles.stat}>
              <Icon icon={Clock} />
              {time}
            </li>
          ) : null}
          <li className={styles.stat}>
            <Icon icon={LockOpen} />
            Open to join
          </li>
        </ul>
      </div>
    </li>
  );
}