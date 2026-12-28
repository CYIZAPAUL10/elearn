"use client";

import { useEffect, useRef, useState } from "react";
import formStyles from "@/components/ui/Form.module.css";
import { crossedWarnings, formatRemaining, speakRemaining } from "@/lib/quiz/timing";
import styles from "./Quiz.module.css";

type Props = {
  courseId: string;
  moduleId: string;
  attemptId: string;
  csrfToken: string;
  deadline: string;
  serverNow: string;
  extended: boolean;
  limitMinutes: number;
};

// Counts down against the SERVER's clock. The countdown text is not a live region, so it never
// interrupts a screen reader; the learner can ask for the time, and warnings come at 5, 2 and 1 minute.
// The server enforces the limit whatever this page does.
export default function QuizTimer(p: Props) {
  const [deadline, setDeadline] = useState(() => Date.parse(p.deadline));
  const [extended, setExtended] = useState(p.extended);
  const [left, setLeft] = useState<number | null>(null);
  const [announce, setAnnounce] = useState("");
  const [busy, setBusy] = useState(false);
  const offset = useRef(Date.parse(p.serverNow) - Date.now());
  const previous = useRef<number | null>(null);
  const finished = useRef(false);

  useEffect(() => {
    function tick() {
      const remaining = deadline - (Date.now() + offset.current);
      setLeft(remaining);
      if (previous.current !== null && remaining > 0 && crossedWarnings(previous.current, remaining).length > 0) {
        setAnnounce(
          `${speakRemaining(remaining)} left in this quiz.${extended ? "" : " You can ask for more time with the Request more time button."}`,
        );
      }
      if (remaining <= 0 && !finished.current) {
        finished.current = true;
        if (extended) {
          setAnnounce("Your extended time has ended. You can still submit your answers.");
        } else {
          setAnnounce("Time is up. Your answers are being submitted.");
          (document.getElementById("quiz-form") as HTMLFormElement | null)?.requestSubmit();
        }
      }
      previous.current = remaining;
    }
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [deadline, extended]);

  async function requestMore() {
    setBusy(true);
    try {
      const res = await fetch(`/api/me/courses/${p.courseId}/modules/${p.moduleId}/quiz/attempts/${p.attemptId}/extend`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json", "x-csrf-token": p.csrfToken },
        body: "{}",
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.current?.deadline) {
        offset.current = Date.parse(data.current.serverNow) - Date.now();
        previous.current = null;
        finished.current = false;
        setDeadline(Date.parse(data.current.deadline));
        setExtended(true);
        setAnnounce("Your time limit was doubled.");
      } else if (res.status === 409) {
        setAnnounce("It is too late to ask for more time. Loading your result.");
        window.location.reload();
      } else {
        setAnnounce("We could not add more time. Please try again.");
      }
    } catch {
      setAnnounce("We could not add more time. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="timer-heading" className={styles.timer}>
      <h2 id="timer-heading">Time</h2>
      <p>
        Time limit: {p.limitMinutes} {p.limitMinutes === 1 ? "minute" : "minutes"}
        {extended ? ", doubled at your request" : ""}.
        {left !== null ? <> Time left: <strong>{formatRemaining(left)}</strong>.</> : null}
      </p>
      <p className={styles.timerActions}>
        <button
          type="button"
          className={formStyles.secondaryButton}
          onClick={() => left !== null && setAnnounce(`${speakRemaining(left)} left.`)}
        >
          How much time is left?
        </button>
        {!extended ? (
          <button type="button" className={formStyles.button} disabled={busy} onClick={() => void requestMore()}>
            Request more time
          </button>
        ) : null}
      </p>
      <p role="status" aria-live="polite">{announce}</p>
    </section>
  );
}
