"use client";

import { useEffect, useState } from "react";
import { isAnswerType, toAnswer } from "@/lib/quiz/answers";
import styles from "./Quiz.module.css";

type Props = { courseId: string; moduleId: string; attemptId: string; csrfToken: string };

// Saves each answer as it is entered. The form still works without this: Submit sends everything.
// Only failures are announced, so a screen reader is not interrupted at every click.
export default function QuizAutosave({ courseId, moduleId, attemptId, csrfToken }: Props) {
  const [saved, setSaved] = useState("Your answers are saved as you go.");
  const [problem, setProblem] = useState("");

  useEffect(() => {
    const form = document.getElementById("quiz-form") as HTMLFormElement | null;
    if (!form) return;
    const url = `/api/me/courses/${courseId}/modules/${moduleId}/quiz/attempts/${attemptId}/answers`;
    const timers = new Map<string, number>();

    async function save(id: string) {
      const type = (form!.elements.namedItem(`t-${id}`) as HTMLInputElement | null)?.value;
      if (!isAnswerType(type)) return;
      const fields = form!.querySelectorAll<HTMLInputElement>(`[name="q-${id}"]`);
      const values = [...fields].filter((f) => f.type === "text" || f.checked).map((f) => f.value);
      setSaved("Saving your answer.");
      try {
        const res = await fetch(url, {
          method: "PUT",
          credentials: "same-origin",
          headers: { "content-type": "application/json", "x-csrf-token": csrfToken },
          body: JSON.stringify({ questionId: id, answer: toAnswer(type, values) }),
        });
        if (res.ok) {
          setSaved("Your answer was saved.");
          setProblem("");
        } else if (res.status === 401 || res.status === 403) {
          setProblem("Your session has ended, so answers are not being saved. Sign in again. Answers you already saved are kept.");
        } else if (res.status === 409) {
          setProblem("This attempt has already been submitted. Reload the page to see your result.");
        } else {
          setProblem("Your last answer could not be saved. It will be sent when you submit the quiz.");
        }
      } catch {
        setProblem("Your last answer could not be saved. Check your connection. It will be sent when you submit the quiz.");
      }
    }

    function onEvent(e: Event) {
      const t = e.target as HTMLInputElement | null;
      const m = /^q-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.exec(t?.name ?? "");
      if (!t || !m) return;
      const id = m[1]!;
      if (t.type === "text") {
        window.clearTimeout(timers.get(id));
        if (e.type === "input") timers.set(id, window.setTimeout(() => void save(id), 800));
        else void save(id); // leaving the box
      } else if (e.type === "change") {
        void save(id);
      }
    }

    form.addEventListener("input", onEvent);
    form.addEventListener("change", onEvent);
    return () => {
      form.removeEventListener("input", onEvent);
      form.removeEventListener("change", onEvent);
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [courseId, moduleId, attemptId, csrfToken]);

  return (
    <>
      <p className={styles.saveNote}>{saved}</p>
      <p role="status" aria-live="polite">{problem}</p>
    </>
  );
}