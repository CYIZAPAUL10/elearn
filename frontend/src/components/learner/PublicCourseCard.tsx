import { BookOpen, Clock, LockOpen } from "lucide-react";
import Link from "next/link";
import Icon from "@/components/ui/Icon";
import type { PublicCourse } from "@/lib/public-courses";
import { durationLabel, lessonsLabel } from "@/lib/public-courses-format";
import { coverFor } from "./CourseCard";
import styles from "./PublicCourseCard.module.css";
export default function PublicCourseCard({ course: c }: { course: PublicCourse }) {
  const time = durationLabel(c.estimatedMinutes);
  return (
    <li className={styles.card}>
      <div className={styles.cover} aria-hidden="true">
        <span className={styles.badge}>Course</span>
        <Icon icon={coverFor(c.id)} className={styles.coverIcon} />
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