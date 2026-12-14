import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createCourseAction } from "@/app/actions/studio";
import NoAccess from "@/components/studio/NoAccess";
import SingleFieldForm from "@/components/studio/SingleFieldForm";
import StatusChip from "@/components/ui/StatusChip";
import { formatDate } from "@/lib/format";
import { getCurrentUser } from "@/lib/session";
import { getStudioCourses } from "@/lib/studio";
import { STATE_LABEL, isStaff } from "@/lib/studio-types";
import styles from "./studio.module.css";
export const metadata: Metadata = { title: "Course studio" };
function stateTone(state: string) {
  return state === "published" ? "done" : "new";
}
export default async function StudioPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!isStaff(user.roles)) return <NoAccess />;
  const result = await getStudioCourses();
  const admin = user.roles.includes("admin");
  return (
    <div className="page-wide">
      <h1>Course studio</h1>
      <p>
        Build courses here. Learners see a course only after you publish it and your organisation
        enrols them.
      </p>
      <section aria-labelledby="courses-heading">
        <h2 id="courses-heading">{admin ? "All courses" : "Your courses"}</h2>
        {!result.ok ? (
          <p>We could not load the courses. Please try again in a few minutes.</p>
        ) : result.data.courses.length === 0 ? (
          <p>There are no courses yet. Create the first one below.</p>
        ) : (
          <ul className={styles.list}>
            {result.data.courses.map((c) => (
              <li key={c.id} className={styles.card}>
                <StatusChip tone={stateTone(c.state)}>{STATE_LABEL[c.state]}</StatusChip>
                <h3>
                  <Link href={`/studio/courses/${c.id}`} prefetch={false}>
                    {c.title}
                  </Link>
                </h3>
                <p className={styles.meta}>Updated {formatDate(c.updatedAt)}.</p>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="create-heading" className={styles.panel}>
        <h2 id="create-heading">Create a course</h2>
        <SingleFieldForm
          action={createCourseAction}
          idPrefix="new-course"
          name="title"
          label="Course title"
          hint="You can change it later. You add the description and the learning outcome on the next page."
          buttonLabel="Create course"
        />
      </section>
    </div>
  );
}