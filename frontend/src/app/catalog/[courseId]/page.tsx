import type { Metadata } from "next";
import { ArrowRight, BookOpen, Building2, Clock } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { enrolAction } from "@/app/actions/enrol";
import Breadcrumb from "@/components/learner/Breadcrumb";
import OutcomeText from "@/components/learner/OutcomeText";
import ShareButton from "@/components/learner/ShareButton";
import { coverFor } from "@/components/learner/CourseCard";
import styles from "@/components/learner/CoursePage.module.css";
import facts from "@/components/learner/QuizInfo.module.css";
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
  // The picture is decoration: the title is right beside it, so it has an empty alt text.
  const heroCover = course.coverUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img className={styles.heroImage} src={course.coverUrl} alt="" width={800} height={450} />
  ) : (
    <Icon icon={coverFor(course.id)} className={styles.heroIcon} />
  );
  return (
    <div className="page-wide">
      {message ? <UrlNotice message={message} /> : null}
      <Breadcrumb
        items={[{ label: "Home", href: "/" }, { label: "Courses", href: "/catalog" }, { label: course.title }]}
      />
      <header className={styles.hero}>
        <div className={styles.heroText}>
          <p className={styles.eyebrow}>Course</p>
          <h1 className={styles.title}>{course.title}</h1>
          {course.description ? <p className={styles.description}>{course.description}</p> : null}
        </div>
        {heroCover}
      </header>
      <div className={styles.layout}>
        <div className={styles.side}>
          <section className={styles.panel} aria-labelledby="join-heading">
            <h2 id="join-heading">{enrolled ? "You are enrolled" : "Take this course"}</h2>
            {enrolled ? (
              <Link className={styles.cta} href={`/courses/${course.id}`} prefetch={false}>
                Go to the course
                <Icon icon={ArrowRight} />
              </Link>
            ) : user && manages ? (
              <p>
                You manage courses, so you do not enrol in them. To change this course, open the{" "}
                <Link href="/studio">course studio</Link>.
              </p>
            ) : user && user.organizationId ? (
              <form action={enrolAction}>
                <input type="hidden" name="courseId" value={course.id} />
                <p>Enrol yourself to start learning. It is free and you can begin straight away.</p>
                <SubmitButton>Enrol in this course</SubmitButton>
              </form>
            ) : user ? (
              <p>
                To enrol, first join your organisation. You can do that from your{" "}
                <Link href="/dashboard">dashboard</Link>.
              </p>
            ) : (
              <>
                <p>Create an account, then enrol yourself in this course. If you already have an account, sign in.</p>
                <Link className={styles.cta} href="/register" prefetch={false}>
                  Create an account
                  <Icon icon={ArrowRight} />
                </Link>
                <p>
                  Already have an account? <Link href="/login">Sign in</Link>
                </p>
              </>
            )}
          </section>
          <section className={styles.panel} aria-labelledby="facts-heading">
            <h2 id="facts-heading">About this course</h2>
            <ul className={facts.facts}>
              <li className={facts.fact}>
                <Icon icon={Building2} />
                <span>Offered by {course.organizationName}.</span>
              </li>
              <li className={facts.fact}>
                <Icon icon={BookOpen} />
                <span>
                  {lessonsLabel(lessonCount)} in {modules.length} {modules.length === 1 ? "module" : "modules"}.
                </span>
              </li>
              {time ? (
                <li className={facts.fact}>
                  <Icon icon={Clock} />
                  <span>About {time}.</span>
                </li>
              ) : null}
            </ul>
            <ShareButton title={course.title} />
          </section>
        </div>
        <div className={styles.panels}>
          {course.learningOutcome ? (
            <section className={styles.panel} aria-labelledby="outcome-heading">
              <h2 id="outcome-heading">What you will learn</h2>
              <OutcomeText text={course.learningOutcome} />
            </section>
          ) : null}
          {modules.length > 0 ? (
            <section className={styles.panel} aria-labelledby="inside-heading">
              <h2 id="inside-heading">What is inside</h2>
              <ol className={styles.lessons} role="list">
                {modules.map((m, i) => (
                  <li key={i}>
                    <div className={styles.row}>
                      <span className={styles.num} aria-hidden="true">{i + 1}</span>
                      <span className={styles.lessonLink}>
                        <strong>{m.title}</strong>, {lessonsLabel(m.lessonCount)}
                      </span>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}