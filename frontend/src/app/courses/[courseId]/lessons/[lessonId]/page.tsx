import type { Metadata } from "next";
import { ArrowLeft, ArrowRight, CircleCheck } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { markCompleteAction } from "@/app/actions/learning";
import PageNotice from "@/components/auth/PageNotice";
import CourseOutline from "@/components/learner/CourseOutline";
import styles from "@/components/learner/LessonPage.module.css";
import LoadError from "@/components/learner/LoadError";
import Icon from "@/components/ui/Icon";
import ProgressBar from "@/components/ui/ProgressBar";
import SubmitButton from "@/components/ui/SubmitButton";
import UrlNotice from "@/components/ui/UrlNotice";
import { getLessonView, isUuid } from "@/lib/learning";
import { renderLesson } from "@/lib/lesson/render";
import VideoPlayer from "@/components/player/VideoPlayer";

type Props = {
  params: Promise<{ courseId: string; lessonId: string }>;
  searchParams: Promise<{ notice?: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { courseId, lessonId } = await params;
  if (!isUuid(courseId) || !isUuid(lessonId)) return { title: "Lesson not found" };
  const result = await getLessonView(courseId, lessonId);
  return {
    title: result.ok ? `${result.data.lesson.title} | ${result.data.course.title}` : "Lesson",
  };
}

export default async function LessonPage({ params, searchParams }: Props) {
  const { courseId, lessonId } = await params;
  const { notice } = await searchParams;
  if (!isUuid(courseId) || !isUuid(lessonId)) notFound();

  const lessonResult = await getLessonView(courseId, lessonId);
  if (!lessonResult.ok) {
    if (lessonResult.status === 401) redirect("/login");
    if (lessonResult.status === 404) notFound();
    return <LoadError />;
  }

  const { course, lesson, position, previous, next } = lessonResult.data;
  const { modules } = lessonResult.data;
  const complete = lesson.status === "complete";

  const lessons = modules.flatMap((m) => m.lessons);
  const finished = lessons.filter((l) => l.status === "complete").length;
  const lessonUrl = (id: string) => `/courses/${course.id}/lessons/${id}`;
  const body = renderLesson(lesson.body, {
    imageUrl: (id) => lessonResult.data.images[id] ?? null,
    renderVideo: (id) => {
      const v = lessonResult.data.videos[id];
      if (!v) return null;
      return (
        <VideoPlayer
          src={v.url}
          captionsSrc={v.hasCaptions ? `/api/courses/${course.id}/videos/${id}/captions.vtt` : null}
          transcript={v.transcript}
          visualDescription={v.visualDescription}
          label={`Video in ${lesson.title}`}
          autoComplete={
            lesson.status !== "complete" && Object.keys(lessonResult.data.videos).length === 1
              ? { courseId: course.id, lessonId: lesson.id }
              : null
          }
        />
      );
    },
  });

  return (
    <div className="page-wide">
      {notice === "completed" ? <UrlNotice message="Lesson marked as complete." /> : null}
      {notice === "complete_failed" ? (
        <PageNotice message="We could not save your progress. Please try again." />
      ) : null}

      <div className={styles.bar}>
        <div className={styles.where}>
          <Link className={styles.back} href={`/courses/${course.id}`} prefetch={false}>
            <Icon icon={ArrowLeft} />
            Back to course
          </Link>
          <p className={styles.course}>{course.title}</p>
        </div>
        {lessons.length > 0 ? (
          <div className={styles.progress}>
            <ProgressBar
              label={`${course.title} progress`}
              percent={(finished / lessons.length) * 100}
              caption={`${finished} of ${lessons.length} lessons completed`}
            />
          </div>
        ) : null}
        <nav aria-label="Previous and next lesson" className={styles.steps}>
          {previous ? (
            <Link className={styles.step} href={lessonUrl(previous.id)} prefetch={false} rel="prev">
              <Icon icon={ArrowLeft} />
              Previous lesson
            </Link>
          ) : null}
          {next ? (
            <Link className={`${styles.step} ${styles.forward}`} href={lessonUrl(next.id)} prefetch={false} rel="next">
              Next lesson
              <Icon icon={ArrowRight} />
            </Link>
          ) : null}
        </nav>
      </div>

      <div className={styles.layout}>
        <div className={styles.main}>
          <article className={styles.sheet} aria-labelledby="lesson-title">
            <p className={styles.position}>
              Lesson {position.number} of {position.total}. {lesson.moduleTitle}
            </p>
            <h1 id="lesson-title" className={styles.title}>{lesson.title}</h1>
            <div className={`lesson-content lesson-card ${styles.body}`}>{body}</div>
          </article>

          <section aria-labelledby="progress-heading" className={`lesson-complete ${styles.complete}`}>
            <h2 id="progress-heading">Your progress</h2>
            {complete ? (
              <p className={styles.done}>
                <Icon icon={CircleCheck} before />
                You have completed this lesson.
              </p>
            ) : (
              <form action={markCompleteAction}>
                <input type="hidden" name="courseId" value={course.id} />
                <input type="hidden" name="lessonId" value={lesson.id} />
                <p>
                  When you have finished, mark this lesson as complete. You can do this even if you
                  skipped parts of it.
                </p>
                <SubmitButton>Mark lesson as complete</SubmitButton>
              </form>
            )}
          </section>

          <nav aria-label="Lesson navigation" className="lesson-nav">
            <ul>
              <li>
                {previous ? (
                  <Link href={lessonUrl(previous.id)} prefetch={false} rel="prev">
                    <Icon icon={ArrowLeft} />Previous lesson: {previous.title}
                  </Link>
                ) : null}
              </li>
              <li>
                {next ? (
                  <Link href={lessonUrl(next.id)} prefetch={false} rel="next">
                    Next lesson: {next.title}<Icon icon={ArrowRight} />
                  </Link>
                ) : (
                  <Link href={`/courses/${course.id}`} prefetch={false}>
                    Back to the course<Icon icon={ArrowRight} />
                  </Link>
                )}
              </li>
            </ul>
          </nav>
        </div>
        {modules.length > 0 ? (
          <CourseOutline
            courseId={course.id}
            modules={modules}
            currentLessonId={lesson.id}
            summary={`${finished} of ${lessons.length} lessons completed`}
          />
        ) : null}
      </div>
    </div>
  );
}
