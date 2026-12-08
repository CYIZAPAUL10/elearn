import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  addLessonAction,
  addModuleAction,
  archiveCourseAction,
  enrolAction,
  renameModuleAction,
} from "@/app/actions/studio";
import PageNotice from "@/components/auth/PageNotice";
import Breadcrumb from "@/components/learner/Breadcrumb";
import LoadError from "@/components/learner/LoadError";
import CourseDetailsForm from "@/components/studio/CourseDetailsForm";
import FocusOnLoad from "@/components/studio/FocusOnLoad";
import MoveButtons from "@/components/studio/MoveButtons";
import NoAccess from "@/components/studio/NoAccess";
import PublishPanel from "@/components/studio/PublishPanel";
import SingleFieldForm from "@/components/studio/SingleFieldForm";
import formStyles from "@/components/ui/Form.module.css";
import SubmitButton from "@/components/ui/SubmitButton";
import UrlNotice from "@/components/ui/UrlNotice";
import { formatDate } from "@/lib/format";
import { isUuid } from "@/lib/learning";
import { getCurrentUser } from "@/lib/session";
import { getEnrollments, getMembers, getStudioCourse } from "@/lib/studio";
import { STATE_LABEL, isStaff, lessonStatus } from "@/lib/studio-types";
import styles from "../../studio.module.css";

type Props = {
  params: Promise<{ courseId: string }>;
  searchParams: Promise<{ notice?: string; focus?: string }>;
};

const NOTICES: Record<string, { text: string; ok: boolean }> = {
  course_created: { text: "Your course was created. Add a module and some lessons.", ok: true },
  details_saved: { text: "The course details were saved.", ok: true },
  module_added: { text: "The module was added.", ok: true },
  module_renamed: { text: "The module was renamed.", ok: true },
  lesson_added: { text: "The lesson was added.", ok: true },
  module_deleted: { text: "The module was deleted.", ok: true },
  lesson_deleted: { text: "The lesson was deleted.", ok: true },
  published: { text: "The course is published. Enrolled learners can see it now.", ok: true },
  archived: { text: "The course was archived. Learners can no longer see it.", ok: true },
  enrolled: { text: "The person was enrolled.", ok: true },
  move_failed: { text: "The item could not be moved. Reload the page and try again.", ok: false },
  delete_failed: { text: "The item could not be deleted. Reload the page and try again.", ok: false },
  archive_failed: { text: "The course could not be archived. Please try again.", ok: false },
  enrol_failed: { text: "The person could not be enrolled. Please try again.", ok: false },
  enrol_none: { text: "Choose a person to enrol.", ok: false },
};

function focusTargets(focus?: string): string[] {
  if (!focus) return [];
  const [dir, id] = focus.split(":");
  if ((dir !== "up" && dir !== "down") || !id || !isUuid(id)) return [];
  return [`move-${dir}-${id}`, `move-${dir === "up" ? "down" : "up"}-${id}`];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { courseId } = await params;
  if (!isUuid(courseId)) return { title: "Course not found" };
  const result = await getStudioCourse(courseId);
  return { title: result.ok ? `${result.data.course.title} | Course studio` : "Course studio" };
}

export default async function StudioCoursePage({ params, searchParams }: Props) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!isStaff(user.roles)) return <NoAccess />;

  const { courseId } = await params;
  const { notice, focus } = await searchParams;
  if (!isUuid(courseId)) notFound();

  const result = await getStudioCourse(courseId);
  if (!result.ok) {
    if (result.status === 401) redirect("/login");
    if (result.status === 404) notFound();
    return <LoadError />;
  }

  const { course, modules } = result.data;
  const admin = user.roles.includes("admin");
  const flash = notice && Object.hasOwn(NOTICES, notice) ? NOTICES[notice] : null;
  const targets = focusTargets(focus);

  const lessons = modules.flatMap((m) => m.lessons);
  const waiting = lessons.filter((l) => !l.publishedAt || l.hasUnpublishedChanges).length;

  const [members, enrollments] = admin
    ? await Promise.all([getMembers(), getEnrollments(course.id)])
    : [null, null];
  const enrolledIds = new Set(enrollments?.ok ? enrollments.data.enrollments.map((e) => e.user.id) : []);
  const candidates = members?.ok ? members.data.members.filter((m) => !enrolledIds.has(m.id)) : [];

  return (
    <>
      {flash?.ok ? <UrlNotice message={flash.text} /> : null}
      {flash && !flash.ok ? <PageNotice message={flash.text} /> : null}
      {targets.length > 0 ? <FocusOnLoad targetIds={targets} /> : null}

      <Breadcrumb
        items={[{ label: "Course studio", href: "/studio" }, { label: course.title }]}
      />
      <h1>{course.title}</h1>
      <p>
        Status: <strong>{STATE_LABEL[course.state]}</strong>
        {course.publishedAt
          ? `. Last published ${formatDate(course.publishedAt)}.`
          : ". Not published yet."}
      </p>

      <section aria-labelledby="details-heading">
        <h2 id="details-heading">Course details</h2>
        <CourseDetailsForm course={course} />
      </section>

      <section aria-labelledby="structure-heading">
        <h2 id="structure-heading">Modules and lessons</h2>
        {modules.length === 0 ? <p>This course has no modules yet. Add the first one below.</p> : null}

        {modules.map((m, mi) => (
          <section key={m.id} aria-labelledby={`module-${m.id}`} className={styles.module}>
            <h3 id={`module-${m.id}`}>{m.title}</h3>
            <div className={styles.row}>
              <MoveButtons
                kind="module"
                courseId={course.id}
                itemId={m.id}
                name={`module ${m.title}`}
                position={mi + 1}
                total={modules.length}
              />
              <Link href={`/studio/courses/${course.id}/delete?module=${m.id}`} prefetch={false}>
                Delete<span className="visually-hidden"> module {m.title}</span>
              </Link>
              <Link href={`/studio/courses/${course.id}/modules/${m.id}/quiz`} prefetch={false}>
                Edit quiz<span className="visually-hidden"> for module {m.title}</span>
              </Link>
            </div>

            <details className={styles.details}>
              <summary>
                Rename<span className="visually-hidden"> module {m.title}</span>
              </summary>
              <SingleFieldForm
                action={renameModuleAction}
                idPrefix={`rename-${m.id}`}
                name="title"
                label={`New title for the module “${m.title}”`}
                buttonLabel="Rename module"
                hidden={{ courseId: course.id, moduleId: m.id }}
                defaultValue={m.title}
              />
            </details>

            {m.lessons.length === 0 ? (
              <p>This module has no lessons yet.</p>
            ) : (
              <ol className={styles.lessons}>
                {m.lessons.map((l, li) => (
                  <li key={l.id} className={styles.lesson}>
                    <div className={styles.row}>
                      <span>
                          <Link href={`/studio/courses/${course.id}/lessons/${l.id}`} prefetch={false}>
                          <strong>{l.title}</strong>
                        </Link>{" "}
                        <span className={styles.status}>({lessonStatus(l)})</span>
                      </span>
                      <MoveButtons
                        kind="lesson"
                        courseId={course.id}
                        itemId={l.id}
                        name={l.title}
                        position={li + 1}
                        total={m.lessons.length}
                      />
                      <Link href={`/studio/courses/${course.id}/delete?lesson=${l.id}`} prefetch={false}>
                        Delete<span className="visually-hidden"> lesson {l.title}</span>
                      </Link>
                    </div>
                  </li>
                ))}
              </ol>
            )}

            <SingleFieldForm
              action={addLessonAction}
              idPrefix={`add-lesson-${m.id}`}
              name="title"
              label={`Title of a new lesson in “${m.title}”`}
              buttonLabel="Add lesson"
              hidden={{ courseId: course.id, moduleId: m.id }}
            />
          </section>
        ))}

        <SingleFieldForm
          action={addModuleAction}
          idPrefix="add-module"
          name="title"
          label="Title of a new module"
          hint="A module groups lessons, for example “Getting started”."
          buttonLabel="Add module"
          hidden={{ courseId: course.id }}
        />
      </section>

      <section aria-labelledby="publish-heading">
        <h2 id="publish-heading">Publish</h2>
        <p>
          Learners see only what you publish. Publishing checks every lesson and tells you in plain
          language what to fix.
          {course.state === "published" && waiting > 0
            ? ` ${waiting} lesson${waiting === 1 ? " has" : "s have"} changes that learners cannot see yet.`
            : ""}
        </p>
        <PublishPanel
          courseId={course.id}
          idleLabel="Check and publish"
        />
      </section>

      {admin ? (
        <section aria-labelledby="enrol-heading">
          <h2 id="enrol-heading">Enrolment</h2>
          <p>Only enrolled people can see a published course.</p>
          {enrollments && !enrollments.ok ? (
            <p>We could not load the list of enrolled people. Please try again later.</p>
          ) : enrollments && enrollments.data.enrollments.length === 0 ? (
            <p>Nobody is enrolled yet.</p>
          ) : (
            <ul>
              {enrollments?.data.enrollments.map((e) => (
                <li key={e.id}>
                  {e.user.displayName} ({e.user.email ?? e.user.username ?? "no sign-in name"})
                </li>
              ))}
            </ul>
          )}
          {members && !members.ok ? (
            <p>We could not load the members of your organisation.</p>
          ) : candidates.length === 0 ? (
            <p>Everyone in your organisation is already enrolled.</p>
          ) : (
            <form action={enrolAction}>
              <input type="hidden" name="courseId" value={course.id} />
              <div className={formStyles.field}>
                <label htmlFor="enrol-user" className={formStyles.label}>
                  Person to enrol
                </label>
                <select id="enrol-user" name="userId" className={formStyles.input} defaultValue="">
                  <option value="">Choose a person</option>
                  {candidates.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.displayName} ({m.email ?? m.username ?? "no sign-in name"})
                    </option>
                  ))}
                </select>
              </div>
              <SubmitButton>Enrol this person</SubmitButton>
            </form>
          )}
        </section>
      ) : null}

      {course.state !== "archived" ? (
        <section aria-labelledby="archive-heading">
          <h2 id="archive-heading">Archive</h2>
          <p>
            Archiving hides the course from learners. Nothing is deleted, and you can publish the
            course again later.
          </p>
          <form action={archiveCourseAction}>
            <input type="hidden" name="courseId" value={course.id} />
            <SubmitButton>Archive this course</SubmitButton>
          </form>
        </section>
      ) : null}
    </>
  );
}