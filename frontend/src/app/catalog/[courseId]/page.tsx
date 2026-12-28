import type { Metadata } from "next";
import { ArrowRight, BookOpen, Building2, Clock, Layers } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { enrolAction } from "@/app/actions/enrol";
import Breadcrumb from "@/components/learner/Breadcrumb";
import OutcomeText from "@/components/learner/OutcomeText";
import ShareButton from "@/components/learner/ShareButton";
import CourseAside from "@/components/learner/CourseAside";
import styles from "@/components/learner/CoursePage.module.css";
import Icon from "@/components/ui/Icon";
import SubmitButton from "@/components/ui/SubmitButton";
import UrlNotice from "@/components/ui/UrlNotice";
import { getCourseView, isUuid } from "@/lib/learning";
import { getPublicCourse } from "@/lib/public-courses";
import { durationLabel, lessonsLabel } from "@/lib/public-courses-format";
import { getCurrentUser } from "@/lib/session";
type Props = {
  params: Promise<{ courseId: string }>;
  searchParams: Promise<{ notice?: string }>;
};
const NOTICES: Record<string, string> = {
  enrol_closed: "Your organisation ended your enrolment in this course. Ask them to enrol you again.",
  enrol_failed: "We could not enrol you. Please try again.",
  enrol_unavailable: "You cannot enrol in this course. Check that you have joined your organisation.",
};
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { courseId } = await params;
  if (!isUuid(courseId)) return { title: "Course not found" };
  const result = await getPublicCourse(courseId);
  if (!result.ok) return { title: "Course" };
  return { title: result.data.course.title, description: result.data.course.description || undefined };
}
export default async function CatalogCoursePage({ params, searchParams }: Props) {
  const [{ courseId }, { notice }] = await Promise.all([params, searchParams]);
  if (!isUuid(courseId)) notFound();
  const result = await getPublicCourse(courseId);
  if (!result.ok) {
    if (result.status === 404) notFound();
    return (
      <>
        <h1>We could not load this course</h1>
        <p>Please try again in a few minutes.</p>
      </>
    );
  }
  const { course, modules, lessonCount } = result.data;
  const time = durationLabel(course.estimatedMinutes);
  const user = await getCurrentUser();
  const mine = user ? await getCourseView(courseId) : null;
  const enrolled = mine?.ok === true;
  const manages = user ? user.roles.includes("instructor") || user.roles.includes("admin") : false;
  const message = notice ? NOTICES[notice] : undefined;
  const modulesLabel = `${modules.length} ${modules.length === 1 ? "module" : "modules"}`;
  return (
    <div className="page-wide">
      {message ? <UrlNotice message={message} /> : null}
      <Breadcrumb
        items={[{ label: "Home", href: "/" }, { label: "Courses", href: "/catalog" }, { label: course.title }]}
      />
      <header className={styles.hero}>
        <h1 className={styles.title}>{course.title}</h1>
        {course.description ? <p className={styles.description}>{course.description}</p> : null}
        <ul className={styles.meta}>
          {time ? (
            <li className={styles.metaItem}>
              <Icon icon={Clock} />
              {time}
            </li>
          ) : null}
          <li className={styles.metaItem}>
            <Icon icon={BookOpen} />
            {lessonsLabel(lessonCount)}
          </li>
          <li className={styles.metaItem}>
            <Icon icon={Layers} />
            {modulesLabel}
          </li>
        </ul>
        <section className={styles.heroJoin} aria-labelledby="join-heading">
          <h2 id="join-heading" className="visually-hidden">
            {enrolled ? "You are enrolled" : "Take this course"}
          </h2>
          {enrolled ? (
            <div className={styles.heroActions}>
              <Link className={styles.cta} href={`/courses/${course.id}`} prefetch={false}>
                Go to the course
                <Icon icon={ArrowRight} />
              </Link>
              <p className={styles.heroNote}>You are enrolled.</p>
            </div>
          ) : user && manages ? (
            <p className={styles.heroNote}>
              You manage courses, so you do not enrol in them. To change this course, open the{" "}
              <Link href="/studio">course studio</Link>.
            </p>
          ) : user && user.organizationId ? (
            <form action={enrolAction}>
              <input type="hidden" name="courseId" value={course.id} />
              <div className={styles.heroActions}>
                <SubmitButton>Enrol in this course</SubmitButton>
                <p className={styles.heroNote}>It is free and you can begin straight away.</p>
              </div>
            </form>
          ) : user ? (
            <p className={styles.heroNote}>
              To enrol, first join your organisation. You can do that from your{" "}
              <Link href="/dashboard">dashboard</Link>.
            </p>
          ) : (
            <>
              <p className={styles.heroNote}>Create a free account, then enrol yourself in this course.</p>
              <div className={styles.heroActions}>
                <Link className={styles.cta} href="/register" prefetch={false}>
                  Create an account
                  <Icon icon={ArrowRight} />
                </Link>
                <p className={styles.heroNote}>
                  Already have an account? <Link href="/login">Sign in</Link>
                </p>
              </div>
            </>
          )}
        </section>
      </header>
      <div className={styles.layout}>
        <div className={styles.content}>
          {course.learningOutcome ? (
            <section className={styles.panel} aria-labelledby="outcome-heading">
              <h2 id="outcome-heading">What you will learn</h2>
              <OutcomeText text={course.learningOutcome} />
            </section>
          ) : null}
          {modules.length > 0 ? (
            <section className={styles.curriculum} aria-labelledby="inside-heading">
              <h2 id="inside-heading">What is inside</h2>
              <ol className={styles.moduleList} role="list">
                {modules.map((m, i) => (
                  <li key={i} className={styles.moduleHead}>
                    <strong className={styles.moduleTitle}>
                      Module {i + 1}: {m.title}
                    </strong>
                    <span className={styles.moduleCount}>{lessonsLabel(m.lessonCount)}</span>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}
        </div>
        <CourseAside courseId={course.id} coverUrl={course.coverUrl}>
          <h2>About this course</h2>
          <ul className={styles.facts}>
            <li>
              <Icon icon={Building2} />
              Offered by {course.organizationName}
            </li>
            <li>
              <Icon icon={BookOpen} />
              {lessonsLabel(lessonCount)} in {modulesLabel}
            </li>
            {time ? (
              <li>
                <Icon icon={Clock} />
                About {time} of learning
              </li>
            ) : null}
          </ul>
          <ShareButton title={course.title} />
        </CourseAside>
      </div>
    </div>
  );
}
