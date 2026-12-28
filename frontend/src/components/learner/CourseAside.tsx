import type { ReactNode } from "react";
import Icon from "@/components/ui/Icon";
import { coverFor } from "./CourseCard";
import styles from "./CoursePage.module.css";

/** The card beside a course: its picture and some facts. The picture is decoration, so it has no text. */
export default function CourseAside({
  courseId,
  coverUrl,
  children,
}: {
  courseId: string;
  coverUrl?: string | null;
  children: ReactNode;
}) {
  return (
    <aside className={styles.aside} aria-label="About this course">
      <div className={styles.cover} aria-hidden="true">
        {coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className={styles.coverImage} src={coverUrl} alt="" width={800} height={450} />
        ) : (
          <Icon icon={coverFor(courseId)} className={styles.coverIcon} />
        )}
      </div>
      <div className={styles.asideBody}>{children}</div>
    </aside>
  );
}
