import { Check, CircleCheck, RotateCcw, X } from "lucide-react";
import Link from "next/link";
import { startQuizAction } from "@/app/actions/learning";
import formStyles from "@/components/ui/Form.module.css";
import Icon from "@/components/ui/Icon";
import SubmitButton from "@/components/ui/SubmitButton";
import type { ResultView } from "@/lib/quiz";
import FocusById from "./FocusById";
import styles from "./Quiz.module.css";
type Props = { courseId: string; moduleId: string; result: ResultView };
export default function QuizResult({ courseId, moduleId, result }: Props) {
  const { attempt, items } = result;
  const right = items.filter((i) => i.correct).length;
  const canRetry = result.attemptsLeft === null || result.attemptsLeft > 0;
  return (
    <>
      <FocusById id="result-heading" />
      <section aria-labelledby="result-heading" className={styles.result}>
        <div className={styles.verdict}>
          {/* The same score is in the text beside it, so this large copy is only for the eye */}
          <span className={attempt.passed ? `${styles.score} ${styles.passed}` : styles.score} aria-hidden="true">
            <Icon icon={attempt.passed ? CircleCheck : RotateCcw} />
            {attempt.scorePct}%
          </span>
          <div className={styles.verdictText}>
            <h2 id="result-heading" tabIndex={-1}>Your result</h2>
            {result.timedOut ? <p>Time ran out, so the answers you had saved were submitted.</p> : null}
            {result.late ? <p>You submitted after the time limit had ended.</p> : null}
            <p role="status">
              Result: <strong>{attempt.passed ? "Passed" : "Not passed"}</strong>. You scored {attempt.scorePct}% ({result.earned}{" "}
              of {result.total} {result.total === 1 ? "point" : "points"}). The pass mark is {result.passMark}%. You answered{" "}
              {right} of {items.length} {items.length === 1 ? "question" : "questions"} correctly.
            </p>
          </div>
        </div>
        <ol className={styles.items}>
          {items.map((it, i) => (
            <li key={it.questionId} className={`${styles.item} ${it.correct ? styles.itemRight : styles.itemWrong}`}>
              <Icon icon={it.correct ? Check : X} className={styles.itemIcon} />
              <div className={styles.itemBody}>
                <strong>Question {i + 1}: {it.correct ? "Correct" : "Incorrect"}.</strong> {it.prompt}
                {it.explanation ? <p>{it.explanation}</p> : null}
              </div>
            </li>
          ))}
        </ol>
      </section>
      <p>
        {result.attemptsLeft === null
          ? "You can try this quiz again."
          : canRetry
            ? `You have ${result.attemptsLeft} ${result.attemptsLeft === 1 ? "attempt" : "attempts"} left.`
            : "You have used all the attempts allowed for this quiz."}
      </p>
      <div className={styles.next}>
        {canRetry ? (
          <form action={startQuizAction}>
            <input type="hidden" name="courseId" value={courseId} />
            <input type="hidden" name="moduleId" value={moduleId} />
            <SubmitButton>Try again</SubmitButton>
          </form>
        ) : null}
        <Link className={formStyles.secondaryButton} href={`/courses/${courseId}`} prefetch={false}>
          Back to the course
        </Link>
      </div>
    </>
  );
}
