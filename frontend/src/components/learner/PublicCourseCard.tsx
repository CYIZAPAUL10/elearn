import { ArrowRight } from "lucide-react";
import Link from "next/link";
import grid from "@/components/ui/CardGrid.module.css";
import Icon from "@/components/ui/Icon";
import type { PublicCourse } from "@/lib/public-courses";
import { durationLabel, lessonsLabel } from "@/lib/public-courses-format";
import { coverFor } from "./CourseCard";
import styles from "./CourseCard.module.css";
export default function PublicCourseCard({ course: c }: { course: PublicCourse }) {
  const time = durationLabel(c.estimatedMinutes);
  return (
    <li className={`${grid.card} ${styles.card}`}>
      <div className={styles.cover} aria-hidden="true">
        <Icon icon={coverFor(c.id)} />
      </div>
      <h3 className={styles.title}>
        <Link href={`/catalog/${c.id}`} prefetch={false}>
          {c.title}
        </Link>
      </h3>
      {c.description ? <p className={styles.description}>{c.description}</p> : null}
      <p className={styles.note}>
        {lessonsLabel(c.lessonCount)}
        {time ? `, about ${time}` : ""}
      </p>
      <div className={styles.bottom}>
        <Link className={styles.cta} href={`/catalog/${c.id}`} prefetch={false}>
          Learn more<span className="visually-hidden"> about {c.title}</span>
          <Icon icon={ArrowRight} />
        </Link>
      </div>
    </li>
  );
}