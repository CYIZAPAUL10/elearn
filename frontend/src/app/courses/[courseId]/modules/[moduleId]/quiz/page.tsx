import type { Metadata } from "next";
import { Clock, Flag, ListChecks, RotateCcw, Target } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getEditorCsrfToken } from "@/app/actions/editor";
import { startQuizAction } from "@/app/actions/learning";
import PageNotice from "@/components/auth/PageNotice";
import Breadcrumb from "@/components/learner/Breadcrumb";
import LoadError from "@/components/learner/LoadError";
import styles from "@/components/learner/QuizInfo.module.css";
import QuizAutosave from "@/components/learner/QuizAutosave";
import QuizForm from "@/components/learner/QuizForm";
import QuizResult from "@/components/learner/QuizResult";
import Icon from "@/components/ui/Icon";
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
  return (
    <div className="page-wide">
      <div className="lesson-page">
      {flash ? <PageNotice message={flash} /> : null}
      <Breadcrumb items={crumbs} />
      <h1>{quiz.title}</h1>
      {view?.status === "in_progress" ? (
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
      ) : null}
      {view?.status === "submitted" ? (
        <QuizResult courseId={courseId} moduleId={moduleId} result={view.result} />
      ) : null}
      {!view ? (
        <>
          {quiz.instructions ? <p>{quiz.instructions}</p> : null}
          <div className={styles.panel}>
            <ul className={styles.facts}>
              <li className={styles.fact}>
                <Icon icon={ListChecks} />
                <span>
                  {quiz.questionCount} {quiz.questionCount === 1 ? "question" : "questions"}, {quiz.totalPoints}{" "}
                  {quiz.totalPoints === 1 ? "point" : "points"} in all.
                </span>
              </li>
              <li className={styles.fact}>
                <Icon icon={Target} />
                <span>Pass mark: {quiz.passMark}%.</span>
              </li>
              {quiz.timeLimitMinutes ? (
                <li className={styles.fact}>
                  <Icon icon={Clock} />
                  <span>
                    Time limit: {quiz.timeLimitMinutes} {quiz.timeLimitMinutes === 1 ? "minute" : "minutes"}, starting
                    when you start the quiz. You can ask for double the time at any moment before it ends. You do not
                    need anyone&apos;s approval.
                  </span>
                </li>
              ) : null}
              <li className={styles.fact}>
                <Icon icon={RotateCcw} />
                <span>
                  {quiz.maxAttempts === null
                    ? "You can take this quiz as many times as you like."
                    : `Attempts allowed: ${quiz.maxAttempts}. Attempts left: ${attemptsLeft ?? 0}.`}
                </span>
              </li>
              <li className={styles.fact}>
                <Icon icon={Flag} />
                <span>{quiz.required ? "You must pass this quiz to complete the course." : "This quiz is optional."}</span>
              </li>
            </ul>
          </div>
          {attempts.length > 0 ? (
            <section aria-labelledby="past-heading">
              <h2 id="past-heading">Your earlier attempts</h2>
              <ul className={styles.attempts}>
                {attempts.map((a) => (
                  <li key={a.id} className={styles.attempt}>
                    Attempt {a.number}: {a.scorePct}%, {a.passed ? "passed" : "not passed"}
                    {a.submittedAt ? ` on ${formatDate(a.submittedAt)}` : ""}.{" "}
                    <Link href={`/courses/${courseId}/modules/${moduleId}/quiz?attempt=${a.id}`} prefetch={false}>
                      View the result of attempt {a.number}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          <div className={styles.actions}>
            {inProgressAttemptId || attemptsLeft === null || attemptsLeft > 0 ? (
              <form action={startQuizAction}>
                <input type="hidden" name="courseId" value={courseId} />
                <input type="hidden" name="moduleId" value={moduleId} />
                <SubmitButton>
                  {inProgressAttemptId ? "Resume quiz" : attempts.length > 0 ? "Try again" : "Start quiz"}
                </SubmitButton>
              </form>
            ) : (
              <p>You have used all the attempts allowed for this quiz.</p>
            )}
          </div>
        </>
      ) : null}
    </div>
    </div>
  );
}