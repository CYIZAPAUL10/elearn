import type { Metadata } from "next";
import { Clock, Flag, ListChecks, RotateCcw, Target } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getEditorCsrfToken } from "@/app/actions/editor";
import { startQuizAction } from "@/app/actions/learning";
import PageNotice from "@/components/auth/PageNotice";
import Breadcrumb from "@/components/learner/Breadcrumb";
import LoadError from "@/components/learner/LoadError";
import banner from "@/components/learner/CoursePage.module.css";
import styles from "@/components/learner/QuizInfo.module.css";
import QuizAutosave from "@/components/learner/QuizAutosave";
import QuizForm from "@/components/learner/QuizForm";
import QuizResult from "@/components/learner/QuizResult";
import Icon from "@/components/ui/Icon";
import StatusChip from "@/components/ui/StatusChip";
import SubmitButton from "@/components/ui/SubmitButton";
import { formatDate } from "@/lib/format";
import { getCourseView, isUuid } from "@/lib/learning";
import { getAttempt, getQuizInfo } from "@/lib/quiz";
import QuizTimer from "@/components/learner/QuizTimer";
type Props = {
  params: Promise<{ courseId: string; moduleId: string }>;
  searchParams: Promise<{ attempt?: string; notice?: string }>;
};
const NOTICES: Record<string, string> = {
  start_failed: "We could not start the quiz. Please try again.",
  no_attempts: "You have used all the attempts allowed for this quiz.",
  submit_failed: "We could not submit your answers. They are saved. Please try again.",
};
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { courseId, moduleId } = await params;
  if (!isUuid(courseId) || !isUuid(moduleId)) return { title: "Quiz not found" };
  const result = await getQuizInfo(courseId, moduleId);
  return { title: result.ok ? `${result.data.quiz.title} | Quiz` : "Quiz" };
}
export default async function QuizPage({ params, searchParams }: Props) {
  const { courseId, moduleId } = await params;
  const { attempt, notice } = await searchParams;
  if (!isUuid(courseId) || !isUuid(moduleId)) notFound();
  const [infoResult, courseResult] = await Promise.all([getQuizInfo(courseId, moduleId), getCourseView(courseId)]);
  if (!infoResult.ok) {
    if (infoResult.status === 401) redirect("/login");
    if (infoResult.status === 404) notFound();
    return <LoadError />;
  }
  const { quiz, attempts, inProgressAttemptId, attemptsLeft } = infoResult.data;
  const courseTitle = courseResult.ok ? courseResult.data.course.title : "Course";
  const flash = notice && Object.hasOwn(NOTICES, notice) ? NOTICES[notice] : null;
  let view = null;
  if (attempt && isUuid(attempt)) {
    const r = await getAttempt(courseId, moduleId, attempt);
    if (!r.ok) {
      if (r.status === 401) redirect("/login");
      if (r.status === 404) notFound();
      return <LoadError />;
    }
    view = r.data;
  }
  const csrfToken = view?.status === "in_progress" ? await getEditorCsrfToken() : null;
  if (view?.status === "in_progress" && !csrfToken) redirect("/login");
  const crumbs = [
    { label: "Dashboard", href: "/dashboard" },
    { label: courseTitle, href: `/courses/${courseId}` },
    { label: quiz.title },
  ];
  const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
  const canStart = Boolean(inProgressAttemptId) || attemptsLeft === null || attemptsLeft > 0;
  return (
    <div className="page-wide">
      {flash ? <PageNotice message={flash} /> : null}
      <Breadcrumb items={crumbs} />
      {view ? (
        <div className="lesson-page">
          <h1>{quiz.title}</h1>
          {view.status === "in_progress" ? (
            <>
              <p>
                Attempt {view.current.number}. Answer the questions, then choose Submit answers at the end.
                {quiz.instructions ? ` ${quiz.instructions}` : ""}
              </p>
              {view.current.deadline && view.current.timeLimitMinutes ? (
                <QuizTimer
                  courseId={courseId}
                  moduleId={moduleId}
                  attemptId={view.current.id}
                  csrfToken={csrfToken!}
                  deadline={view.current.deadline}
                  serverNow={view.current.serverNow}
                  extended={view.current.extended}
                  limitMinutes={view.current.timeLimitMinutes}
                />
              ) : null}
              <QuizAutosave courseId={courseId} moduleId={moduleId} attemptId={view.current.id} csrfToken={csrfToken!} />
              <QuizForm courseId={courseId} moduleId={moduleId} attempt={view.current} />
            </>
          ) : (
            <QuizResult courseId={courseId} moduleId={moduleId} result={view.result} />
          )}
        </div>
      ) : (
        <>
          <header className={banner.hero}>
            <h1 className={banner.title}>{quiz.title}</h1>
            {quiz.instructions ? <p className={banner.description}>{quiz.instructions}</p> : null}
            <ul className={banner.meta}>
              <li className={banner.metaItem}>
                <Icon icon={ListChecks} />
                {plural(quiz.questionCount, "question")}
              </li>
              <li className={banner.metaItem}>
                <Icon icon={Target} />
                Pass mark: {quiz.passMark}%
              </li>
              {quiz.timeLimitMinutes ? (
                <li className={banner.metaItem}>
                  <Icon icon={Clock} />
                  {plural(quiz.timeLimitMinutes, "minute")}
                </li>
              ) : null}
            </ul>
            {canStart ? (
              <form action={startQuizAction} className={banner.heroActions}>
                <input type="hidden" name="courseId" value={courseId} />
                <input type="hidden" name="moduleId" value={moduleId} />
                <SubmitButton>
                  {inProgressAttemptId ? "Resume quiz" : attempts.length > 0 ? "Try again" : "Start quiz"}
                </SubmitButton>
              </form>
            ) : (
              <p className={banner.heroNote}>You have used all the attempts allowed for this quiz.</p>
            )}
          </header>
          <div className={styles.columns}>
            <section aria-labelledby="before-heading" className={styles.panel}>
              <h2 id="before-heading">Before you start</h2>
              <ul className={styles.facts}>
                <li className={styles.fact}>
                  <Icon icon={Flag} />
                  <span>{quiz.required ? "You must pass this quiz to complete the course." : "This quiz is optional."}</span>
                </li>
                <li className={styles.fact}>
                  <Icon icon={Target} />
                  <span>
                    You need {quiz.passMark}% to pass. There {quiz.totalPoints === 1 ? "is" : "are"}{" "}
                    {plural(quiz.totalPoints, "point")} in all.
                  </span>
                </li>
                <li className={styles.fact}>
                  <Icon icon={RotateCcw} />
                  <span>
                    {quiz.maxAttempts === null
                      ? "You can take this quiz as many times as you like."
                      : `Attempts allowed: ${quiz.maxAttempts}. Attempts left: ${attemptsLeft ?? 0}.`}
                  </span>
                </li>
                {quiz.timeLimitMinutes ? (
                  <li className={styles.fact}>
                    <Icon icon={Clock} />
                    <span>
                      Time limit: {plural(quiz.timeLimitMinutes, "minute")}, starting when you start the quiz. You can
                      ask for double the time at any moment before it ends. You do not need anyone&apos;s approval.
                    </span>
                  </li>
                ) : null}
              </ul>
            </section>
            {attempts.length > 0 ? (
              <section aria-labelledby="past-heading" className={styles.panel}>
                <h2 id="past-heading">Your earlier attempts</h2>
                <ul className={styles.attempts}>
                  {attempts.map((a) => (
                    <li key={a.id} className={styles.attempt}>
                      <span className={styles.attemptText}>
                        <strong>
                          Attempt {a.number}: {a.scorePct}%
                        </strong>
                        {a.submittedAt ? ` on ${formatDate(a.submittedAt)}` : ""}
                      </span>
                      <StatusChip tone={a.passed ? "done" : "new"} icon={a.passed ? undefined : RotateCcw}>
                        {a.passed ? "Passed" : "Not passed"}
                      </StatusChip>
                      <Link href={`/courses/${courseId}/modules/${moduleId}/quiz?attempt=${a.id}`} prefetch={false}>
                        View the result of attempt {a.number}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </div>
        </>
      )}
    </div>
  );
}
