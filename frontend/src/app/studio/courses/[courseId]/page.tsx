import type { Metadata } from "next";
import { Archive, BookOpen, Clock, Layers, ListChecks, Pencil, PencilLine, Trash2 } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  addLessonAction,
  addModuleAction,
  archiveCourseAction,
  renameModuleAction,
} from "@/app/actions/studio";
import PageNotice from "@/components/auth/PageNotice";
import Breadcrumb from "@/components/learner/Breadcrumb";
import banner from "@/components/learner/CoursePage.module.css";
import LoadError from "@/components/learner/LoadError";
import CourseDetailsForm from "@/components/studio/CourseDetailsForm";
import CoverImagePanel from "@/components/studio/CoverImagePanel";
import CertificatePanel from "@/components/studio/CertificatePanel";
import FocusOnLoad from "@/components/studio/FocusOnLoad";
import MoveButtons from "@/components/studio/MoveButtons";
import NoAccess from "@/components/studio/NoAccess";
import PublishPanel from "@/components/studio/PublishPanel";
import SingleFieldForm from "@/components/studio/SingleFieldForm";
import form from "@/components/ui/Form.module.css";
import Icon from "@/components/ui/Icon";
import StatusChip from "@/components/ui/StatusChip";
import UrlNotice from "@/components/ui/UrlNotice";
import { formatDate } from "@/lib/format";
import { isUuid } from "@/lib/learning";
import { getCurrentUser } from "@/lib/session";
import { STATE_LABEL, isStaff, lessonStatus, type StudioLesson } from "@/lib/studio-types";
import styles from "../../studio.module.css";
import { getStudioCourse } from "@/lib/studio";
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
function lessonTone(l: StudioLesson) {
  return !l.publishedAt ? "new" : l.hasUnpublishedChanges ? "progress" : "done";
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
  return (
    <div className="page-wide">
      {flash?.ok ? <UrlNotice message={flash.text} /> : null}
      {flash && !flash.ok ? <PageNotice message={flash.text} /> : null}
      {targets.length > 0 ? <FocusOnLoad targetIds={targets} /> : null}
      <Breadcrumb
        items={[{ label: "Course studio", href: "/studio" }, { label: course.title }]}
      />
      <header className={banner.hero}>
        <p className={styles.state}>
          <StatusChip
            tone={course.state === "published" ? "done" : "new"}
            icon={course.state === "archived" ? Archive : course.state === "draft" ? PencilLine : undefined}
          >
            {STATE_LABEL[course.state]}
          </StatusChip>
          <span>
            {course.publishedAt ? `Last published ${formatDate(course.publishedAt)}` : "Not published yet"}
          </span>
        </p>
        <h1 className={banner.title}>{course.title}</h1>
        <ul className={banner.meta}>
          <li className={banner.metaItem}>
            <Icon icon={Layers} />
            {modules.length} {modules.length === 1 ? "module" : "modules"}
          </li>
          <li className={banner.metaItem}>
            <Icon icon={BookOpen} />
            {lessons.length} {lessons.length === 1 ? "lesson" : "lessons"}
          </li>
          {lessons.length > 0 && waiting > 0 ? (
            <li className={banner.metaItem}>
              <Icon icon={Clock} />
              {waiting} waiting to publish
            </li>
          ) : null}
        </ul>
      </header>
      <div className={styles.layout}>
        <div className={styles.main}>
          <section aria-labelledby="structure-heading" className={styles.structure}>
            <h2 id="structure-heading" className={styles.sectionTitle}>Modules and lessons</h2>
            {modules.length === 0 ? (
              <p className={styles.panel}>This course has no modules yet. Add the first one below.</p>
            ) : null}
            {modules.map((m, mi) => (
              <section key={m.id} aria-labelledby={`module-${m.id}`} className={styles.module}>
                <div className={styles.moduleHead}>
                  <div className={styles.moduleName}>
                    <p className={styles.moduleNo}>Module {mi + 1}</p>
                    <h3 id={`module-${m.id}`} className={styles.moduleTitle}>{m.title}</h3>
                  </div>
                  <div className={styles.toolbar}>
                    <Link className={styles.linkAction} href={`/studio/courses/${course.id}/modules/${m.id}/quiz`} prefetch={false}>
                      <Icon icon={ListChecks} />
                      Edit quiz<span className="visually-hidden"> for module {m.title}</span>
                    </Link>
                    <MoveButtons
                      kind="module"
                      courseId={course.id}
                      itemId={m.id}
                      name={`module ${m.title}`}
                      position={mi + 1}
                      total={modules.length}
                    />
                    <Link className={styles.dangerAction} href={`/studio/courses/${course.id}/delete?module=${m.id}`} prefetch={false}>
                      <Icon icon={Trash2} />
                      Delete<span className="visually-hidden"> module {m.title}</span>
                    </Link>
                  </div>
                </div>
                <details className={styles.rename}>
                  <summary>
                    <Icon icon={Pencil} />
                    Rename<span className="visually-hidden"> module {m.title}</span>
                  </summary>
                  <div className={styles.oneLine}>
                    <SingleFieldForm
                      action={renameModuleAction}
                      idPrefix={`rename-${m.id}`}
                      name="title"
                      label={`New title for the module "${m.title}"`}
                      buttonLabel="Rename module"
                      hidden={{ courseId: course.id, moduleId: m.id }}
                      defaultValue={m.title}
                    />
                  </div>
                </details>
                {m.lessons.length === 0 ? (
                  <p className={styles.noLessons}>This module has no lessons yet.</p>
                ) : (
                  <ol className={styles.lessonList} role="list">
                    {m.lessons.map((l, li) => (
                      <li key={l.id} className={styles.lessonRow}>
                        <span className={styles.num} aria-hidden="true">{li + 1}</span>
                        <span className={styles.lessonMain}>
                          <Link href={`/studio/courses/${course.id}/lessons/${l.id}`} prefetch={false}>
                            <strong>{l.title}</strong>
                          </Link>
                          <StatusChip tone={lessonTone(l)}>{lessonStatus(l)}</StatusChip>
                        </span>
                        <span className={styles.toolbar}>
                          <MoveButtons
                            kind="lesson"
                            courseId={course.id}
                            itemId={l.id}
                            name={l.title}
                            position={li + 1}
                            total={m.lessons.length}
                          />
                          <Link className={styles.dangerAction} href={`/studio/courses/${course.id}/delete?lesson=${l.id}`} prefetch={false}>
                            <Icon icon={Trash2} />
                            Delete<span className="visually-hidden"> lesson {l.title}</span>
                          </Link>
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
                <div className={`${styles.oneLine} ${styles.addLesson}`}>
                  <SingleFieldForm
                    action={addLessonAction}
                    idPrefix={`add-lesson-${m.id}`}
                    name="title"
                    label={`Title of a new lesson in "${m.title}"`}
                    buttonLabel="Add lesson"
                    hidden={{ courseId: course.id, moduleId: m.id }}
                  />
                </div>
              </section>
            ))}
            <div className={`${styles.panel} ${styles.oneLine}`}>
              <SingleFieldForm
                action={addModuleAction}
                idPrefix="add-module"
                name="title"
                label="Title of a new module"
                hint={"A module groups lessons, for example \u201cGetting started\u201d."}
                buttonLabel="Add module"
                hidden={{ courseId: course.id }}
              />
            </div>
          </section>
          <section aria-labelledby="details-heading" className={styles.panel}>
            <h2 id="details-heading">Course details</h2>
            <CourseDetailsForm course={course} />
          </section>
        </div>
        <div className={styles.side}>
          <section aria-labelledby="publish-heading" className={styles.panel}>
            <h2 id="publish-heading">Publish</h2>
            <p>
              Learners see only what you publish. Publishing checks every lesson and tells you in plain
              language what to fix.
              {course.state === "published" && waiting > 0
                ? ` ${waiting} lesson${waiting === 1 ? " has" : "s have"} changes that learners cannot see yet.`
                : ""}
            </p>
            <PublishPanel courseId={course.id} idleLabel="Check and publish" />
          </section>
          <section aria-labelledby="cover-heading" className={styles.panel}>
            <h2 id="cover-heading">Course picture</h2>
            <CoverImagePanel courseId={course.id} />
          </section>
          <section aria-labelledby="certificate-heading" className={styles.panel}>
            <h2 id="certificate-heading">Certificate</h2>
            <CertificatePanel courseId={course.id} />
          </section>
          <section aria-labelledby="people-heading" className={styles.panel}>
            <h2 id="people-heading">People and progress</h2>
            <p>
              <Link href={`/reports/${course.id}`}>View the progress and completion report</Link>
            </p>
            {admin ? (
              <p>
                <Link href={`/admin/enrolments/${course.id}`}>Enrol or withdraw people</Link>
              </p>
            ) : null}
          </section>
          {course.state !== "archived" ? (
            <section aria-labelledby="archive-heading" className={styles.panel}>
              <h2 id="archive-heading">Archive</h2>
              <p>
                Archiving hides the course from learners. Nothing is deleted, and you can publish the
                course again later.
              </p>
              <form action={archiveCourseAction}>
                <input type="hidden" name="courseId" value={course.id} />
                <button type="submit" className={form.secondaryButton}>
                  <Icon icon={Archive} before />
                  Archive this course
                </button>
              </form>
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}
