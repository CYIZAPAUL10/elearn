import type { Metadata } from "next";
import { ArrowRight, BookOpen, Building2, Clock } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import Breadcrumb from "@/components/learner/Breadcrumb";
import styles from "@/components/learner/CoursePage.module.css";
import facts from "@/components/learner/QuizInfo.module.css";
import Icon from "@/components/ui/Icon";
import { getCourseView, isUuid } from "@/lib/learning";
import { getPublicCourse } from "@/lib/public-courses";
import { durationLabel, lessonsLabel } from "@/lib/public-courses-format";
import { getCurrentUser } from "@/lib/session";
type Props = { params: Promise<{ courseId: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { courseId } = await params;
  if (!isUuid(courseId)) return { title: "Course not found" };
  const result = await getPublicCourse(courseId);
  if (!result.ok) return { title: "Course" };
  return { title: result.data.course.title, description: result.data.course.description || undefined };
}
export default async function CatalogCoursePage({ params }: Props) {
  const { courseId } = await params;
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
  return (
    <div className="page-wide">
      <div className={styles.stack}>
        <Breadcrumb items={[{ label: "Home", href: "/" }, { label: course.title }]} />
        <h1 className={styles.title}>{course.title}</h1>
        {course.description ? <p className={styles.description}>{course.description}</p> : null}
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
        </section>
        {course.learningOutcome ? (
          <section className={styles.panel} aria-labelledby="outcome-heading">
            <h2 id="outcome-heading">What you will learn</h2>
            <p>{course.learningOutcome}</p>
          </section>
        ) : null}
        {modules.length > 0 ? (
          <section className={styles.panel} aria-labelledby="inside-heading">
            <h2 id="inside-heading">What is inside</h2>
            <ol className={styles.lessons}>
              {modules.map((m, i) => (
                <li key={i}>
                  <strong>{m.title}</strong>, {lessonsLabel(m.lessonCount)}
                </li>
              ))}
            </ol>
          </section>
        ) : null}
        <section className={styles.panel} aria-labelledby="join-heading">
          <h2 id="join-heading">{enrolled ? "You are enrolled" : "How to take this course"}</h2>
          {enrolled ? (
            <Link className={styles.cta} href={`/courses/${course.id}`} prefetch={false}>
              Go to the course
              <Icon icon={ArrowRight} />
            </Link>
          ) : user ? (
            <p>
              You are signed in, but you are not enrolled in this course yet. Your organisation enrols people
              in courses. Ask them to add you.
            </p>
          ) : (
            <>
              <p>
                Create an account, then your organisation enrols you in the course. If you already have an
                account, sign in.
              </p>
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
      </div>
    </div>
  );
}