"use client";

import { useEffect, useRef, useState } from "react";
import formStyles from "@/components/ui/Form.module.css";
import {
  EMPTY_SETTINGS, MAX_ACCEPTED, MAX_OPTIONS, MAX_QUESTIONS, TYPE_LABEL,
  blankOption, changeType, describeProblems, failureMessages, fromApi, moveItem,
  newQuestion, setCorrect, toBody,
  type ApiQuiz, type Problem, type QuestionDraft, type QuestionType, type Settings,
} from "@/lib/quiz/editor";
import styles from "./QuizEditor.module.css";

type Props = { courseId: string; moduleId: string; csrfToken: string };

const makeId = () => crypto.randomUUID();
const TYPES = Object.keys(TYPE_LABEL) as QuestionType[];

export default function QuizEditor({ courseId, moduleId, csrfToken }: Props) {
  const url = `/api/courses/${courseId}/modules/${moduleId}/quiz`;
  const [phase, setPhase] = useState<"loading" | "failed" | "ready">("loading");
  const [settings, setSettings] = useState<Settings>(EMPTY_SETTINGS);
  const [questions, setQuestions] = useState<QuestionDraft[]>([]);
  const [published, setPublished] = useState(false);
  const [locked, setLocked] = useState(false);
  const [status, setStatus] = useState("");
  const [problems, setProblems] = useState<string[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [focusId, setFocusId] = useState<string | null>(null);
  const summaryRef = useRef<HTMLDivElement>(null);

  function apply(quiz: ApiQuiz) {
    const r = fromApi(quiz);
    setSettings(r.settings);
    setQuestions(r.questions);
    setPublished(r.published);
    setLocked(r.locked);
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(url, { credentials: "same-origin" });
        const data = await res.json().catch(() => null);
        if (cancelled) return;
        if (!res.ok || !data) return setPhase("failed");
        if (data.quiz) apply(data.quiz as ApiQuiz);
        setPhase("ready");
      } catch {
        if (!cancelled) setPhase("failed");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [url]);

  useEffect(() => {
    if (focusId) {
      document.getElementById(focusId)?.focus();
      setFocusId(null);
    }
  }, [focusId]);

  useEffect(() => {
    if (problems.length > 0) summaryRef.current?.focus();
  }, [problems]);

  async function send(method: "PUT" | "POST", path: string, body: unknown) {
    const res = await fetch(path, {
      method,
      credentials: "same-origin",
      headers: { "content-type": "application/json", "x-csrf-token": csrfToken },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => null);
    return { res, data };
  }

  async function save(): Promise<boolean> {
    const built = toBody(settings, questions);
    if (!built.ok) {
      setProblems([built.message]);
      return false;
    }
    setBusy(true);
    setProblems([]);
    setStatus("Saving the quiz.");
    try {
      const { res, data } = await send("PUT", url, built.body);
      if (res.ok && data?.quiz) {
        apply(data.quiz as ApiQuiz);
        const list = describeProblems((data.problems ?? []) as Problem[]);
        setWarnings(list);
        setStatus(list.length ? "The quiz was saved. Some questions are not complete yet." : "The quiz was saved.");
        return true;
      }
      setStatus("");
      setProblems(failureMessages(res.status, data));
      return false;
    } catch {
      setStatus("");
      setProblems(["The quiz could not be saved. Check your connection and try again."]);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function change(action: "publish" | "unpublish") {
    if (action === "publish" && !(await save())) return;
    setBusy(true);
    setProblems([]);
    try {
      const { res, data } = await send("POST", `${url}/${action}`, {});
      if (res.ok && data?.quiz) {
        apply(data.quiz as ApiQuiz);
        setWarnings([]);
        setStatus(action === "publish" ? "The quiz is published." : "The quiz is unpublished.");
      } else {
        setStatus("");
        setProblems(failureMessages(res.status, data));
      }
    } catch {
      setProblems(["The request failed. Check your connection and try again."]);
    } finally {
      setBusy(false);
    }
  }

  const patch = (key: string, fn: (q: QuestionDraft) => QuestionDraft) =>
    setQuestions((qs) => qs.map((q) => (q.key === key ? fn(q) : q)));

  function addQuestion() {
    const q = newQuestion("single", makeId);
    setQuestions((qs) => [...qs, q]);
    setStatus(`Question ${questions.length + 1} was added.`);
    setFocusId(`prompt-${q.key}`);
  }

  function removeQuestion(index: number) {
    setQuestions((qs) => qs.filter((_, i) => i !== index));
    setStatus(`Question ${index + 1} was removed. ${questions.length - 1} left.`);
    setFocusId("add-question");
  }

  function moveQuestion(index: number, dir: "up" | "down") {
    const q = questions[index];
    if (!q) return;
    setQuestions((qs) => moveItem(qs, index, dir));
    setStatus(`Question moved ${dir}. It is now question ${dir === "up" ? index : index + 2}.`);
    setFocusId(`${dir}-${q.key}`);
  }

  if (phase === "loading") return <p role="status">Loading the quiz.</p>;
  if (phase === "failed") {
    return <p role="alert">The quiz could not be loaded. Reload the page to try again.</p>;
  }

  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setSettings((s) => ({ ...s, [k]: v }));
  const n = questions.length;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
      noValidate
    >
      <p>
        Status: <strong>{published ? "Published" : "Not published"}</strong>
      </p>
      <p role="status" aria-live="polite">
        {status}
      </p>

      {problems.length > 0 ? (
        <div ref={summaryRef} tabIndex={-1} className={styles.summary}>
          <h2>{problems.length === 1 ? "There is 1 problem" : `There are ${problems.length} problems`}</h2>
          <ul>
            {problems.map((p, i) => (
              <li key={i}>{p}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {warnings.length > 0 ? (
        <div className={styles.warnings}>
          <h2>To fix before publishing</h2>
          <ul>
            {warnings.map((p, i) => (
              <li key={i}>{p}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <section aria-labelledby="quiz-settings" className={styles.settings}>
        <h2 id="quiz-settings">Quiz settings</h2>
        <div className={formStyles.field}>
          <label htmlFor="quiz-title" className={formStyles.label}>Quiz title</label>
          <input id="quiz-title" className={formStyles.input} value={settings.title} onChange={(e) => set("title", e.target.value)} />
        </div>
        <div className={formStyles.field}>
          <label htmlFor="quiz-instructions" className={formStyles.label}>Instructions for learners (optional)</label>
          <textarea id="quiz-instructions" className={formStyles.input} rows={3} value={settings.instructions} onChange={(e) => set("instructions", e.target.value)} />
        </div>
        <div className={styles.checkRow}>
          <input id="quiz-required" type="checkbox" checked={settings.required} onChange={(e) => set("required", e.target.checked)} />
          <label htmlFor="quiz-required">Learners must pass this quiz to complete the course</label>
        </div>
        <div className={styles.numbers}>
        <div className={formStyles.field}>
          <label htmlFor="quiz-pass" className={formStyles.label}>Pass mark, in percent</label>
          <input id="quiz-pass" className={formStyles.input} inputMode="numeric" value={settings.passMark} onChange={(e) => set("passMark", e.target.value)} />
        </div>
        <div className={formStyles.field}>
          <label htmlFor="quiz-attempts" className={formStyles.label}>Attempts allowed (leave empty for no limit)</label>
          <input id="quiz-attempts" className={formStyles.input} inputMode="numeric" value={settings.maxAttempts} onChange={(e) => set("maxAttempts", e.target.value)} />
        </div>
        <div className={formStyles.field}>
          <label htmlFor="quiz-time" className={formStyles.label}>Time limit in minutes (leave empty for no time limit)</label>
          <input id="quiz-time" className={formStyles.input} inputMode="numeric" value={settings.timeLimitMinutes} onChange={(e) => set("timeLimitMinutes", e.target.value)} />
        </div>
        </div>
      </section>

      <section aria-labelledby="quiz-questions">
        <h2 id="quiz-questions">Questions</h2>
        {locked ? (
          <p className={styles.note}>
            Learners have already started this quiz, so its questions can no longer be changed. You can still change the settings.
          </p>
        ) : null}
        {n === 0 ? <p>This quiz has no questions yet.</p> : null}

        <fieldset disabled={locked} className={styles.questionsBox}>
          <legend className="visually-hidden">Questions</legend>
          {questions.map((q, i) => {
            const choice = q.type === "single" || q.type === "multiple";
            return (
              <fieldset key={q.key} className={styles.question}>
                <legend>Question {i + 1} of {n}</legend>

                <div className={formStyles.field}>
                  <label htmlFor={`type-${q.key}`} className={formStyles.label}>Question type</label>
                  <select id={`type-${q.key}`} className={formStyles.input} value={q.type}
                    onChange={(e) => patch(q.key, (x) => changeType(x, e.target.value as QuestionType, makeId))}>
                    {TYPES.map((t) => (
                      <option key={t} value={t}>{TYPE_LABEL[t]}</option>
                    ))}
                  </select>
                </div>
                <div className={formStyles.field}>
                  <label htmlFor={`prompt-${q.key}`} className={formStyles.label}>Question text</label>
                  <textarea id={`prompt-${q.key}`} className={formStyles.input} rows={2} value={q.prompt}
                    onChange={(e) => patch(q.key, (x) => ({ ...x, prompt: e.target.value }))} />
                </div>
                <div className={formStyles.field}>
                  <label htmlFor={`points-${q.key}`} className={formStyles.label}>Points (1 to 10)</label>
                  <input id={`points-${q.key}`} className={formStyles.input} inputMode="numeric" value={String(q.points)}
                    onChange={(e) => patch(q.key, (x) => ({ ...x, points: Number(e.target.value.replace(/\D/g, "")) }))} />
                </div>

                {choice ? (
                  <fieldset className={styles.options}>
                    <legend>
                      {q.type === "single" ? "Answer options. Mark the one correct answer." : "Answer options. Mark every correct answer."}
                    </legend>
                    {q.options.map((o, oi) => (
                      <div key={o.id} className={styles.optionRow}>
                        <div className={`${formStyles.field} ${styles.grow}`}>
                          <label htmlFor={`opt-${o.id}`} className={formStyles.label}>Text of answer {oi + 1}</label>
                          <input id={`opt-${o.id}`} className={formStyles.input} value={o.text}
                            onChange={(e) => patch(q.key, (x) => ({ ...x, options: x.options.map((y) => (y.id === o.id ? { ...y, text: e.target.value } : y)) }))} />
                        </div>
                        <div className={styles.checkRow}>
                          <input id={`ok-${o.id}`} type={q.type === "single" ? "radio" : "checkbox"} name={`correct-${q.key}`}
                            checked={o.correct} onChange={(e) => patch(q.key, (x) => setCorrect(x, o.id, e.target.checked))} />
                          <label htmlFor={`ok-${o.id}`}>Correct<span className="visually-hidden"> (answer {oi + 1})</span></label>
                        </div>
                        <button type="button" className={styles.button} disabled={q.options.length <= 2}
                          onClick={() => {
                            patch(q.key, (x) => ({ ...x, options: x.options.filter((y) => y.id !== o.id) }));
                            setStatus(`Answer ${oi + 1} was removed.`);
                            setFocusId(`add-opt-${q.key}`);
                          }}>
                          Remove<span className="visually-hidden"> answer {oi + 1} of question {i + 1}</span>
                        </button>
                      </div>
                    ))}
                    <button type="button" id={`add-opt-${q.key}`} className={styles.button} disabled={q.options.length >= MAX_OPTIONS}
                      onClick={() => {
                        const o = blankOption(makeId);
                        patch(q.key, (x) => ({ ...x, options: [...x.options, o] }));
                        setStatus(`Answer ${q.options.length + 1} was added.`);
                        setFocusId(`opt-${o.id}`);
                      }}>
                      Add answer option<span className="visually-hidden"> to question {i + 1}</span>
                    </button>
                  </fieldset>
                ) : null}

                {q.type === "truefalse" ? (
                  <fieldset className={styles.options}>
                    <legend>Correct answer</legend>
                    <div className={styles.checkRow}>
                      <input id={`tf-true-${q.key}`} type="radio" name={`tf-${q.key}`} checked={q.answer}
                        onChange={() => patch(q.key, (x) => ({ ...x, answer: true }))} />
                      <label htmlFor={`tf-true-${q.key}`}>True</label>
                    </div>
                    <div className={styles.checkRow}>
                      <input id={`tf-false-${q.key}`} type="radio" name={`tf-${q.key}`} checked={!q.answer}
                        onChange={() => patch(q.key, (x) => ({ ...x, answer: false }))} />
                      <label htmlFor={`tf-false-${q.key}`}>False</label>
                    </div>
                  </fieldset>
                ) : null}

                {q.type === "short" ? (
                  <fieldset className={styles.options}>
                    <legend>Accepted answers. Capital letters and spaces around the answer do not matter.</legend>
                    {q.accepted.map((a, ai) => (
                      <div key={ai} className={styles.optionRow}>
                        <div className={`${formStyles.field} ${styles.grow}`}>
                          <label htmlFor={`acc-${q.key}-${ai}`} className={formStyles.label}>Accepted answer {ai + 1}</label>
                          <input id={`acc-${q.key}-${ai}`} className={formStyles.input} value={a}
                            onChange={(e) => patch(q.key, (x) => ({ ...x, accepted: x.accepted.map((y, yi) => (yi === ai ? e.target.value : y)) }))} />
                        </div>
                        <button type="button" className={styles.button} disabled={q.accepted.length <= 1}
                          onClick={() => {
                            patch(q.key, (x) => ({ ...x, accepted: x.accepted.filter((_, yi) => yi !== ai) }));
                            setStatus(`Accepted answer ${ai + 1} was removed.`);
                            setFocusId(`add-acc-${q.key}`);
                          }}>
                          Remove<span className="visually-hidden"> accepted answer {ai + 1} of question {i + 1}</span>
                        </button>
                      </div>
                    ))}
                    <button type="button" id={`add-acc-${q.key}`} className={styles.button} disabled={q.accepted.length >= MAX_ACCEPTED}
                      onClick={() => {
                        patch(q.key, (x) => ({ ...x, accepted: [...x.accepted, ""] }));
                        setStatus(`Accepted answer ${q.accepted.length + 1} was added.`);
                        setFocusId(`acc-${q.key}-${q.accepted.length}`);
                      }}>
                      Add accepted answer<span className="visually-hidden"> to question {i + 1}</span>
                    </button>
                  </fieldset>
                ) : null}

                <div className={formStyles.field}>
                  <label htmlFor={`exp-${q.key}`} className={formStyles.label}>Explanation shown after submission (optional)</label>
                  <textarea id={`exp-${q.key}`} className={formStyles.input} rows={2} value={q.explanation}
                    onChange={(e) => patch(q.key, (x) => ({ ...x, explanation: e.target.value }))} />
                </div>

                <div className={styles.controls}>
                  <button type="button" id={`up-${q.key}`} className={styles.button} disabled={i === 0} onClick={() => moveQuestion(i, "up")}>
                    Move up<span className="visually-hidden"> question {i + 1}</span>
                  </button>
                  <button type="button" id={`down-${q.key}`} className={styles.button} disabled={i === n - 1} onClick={() => moveQuestion(i, "down")}>
                    Move down<span className="visually-hidden"> question {i + 1}</span>
                  </button>
                  <button type="button" className={styles.button} onClick={() => removeQuestion(i)}>
                    Remove<span className="visually-hidden"> question {i + 1}</span>
                  </button>
                </div>
              </fieldset>
            );
          })}
        </fieldset>

        <button type="button" id="add-question" className={styles.button} disabled={locked || n >= MAX_QUESTIONS} onClick={addQuestion}>
          Add question
        </button>
      </section>

      <div className={styles.controls}>
        <button type="submit" className={styles.button} disabled={busy}>Save quiz</button>
        {published ? (
          <button type="button" className={styles.button} disabled={busy} onClick={() => void change("unpublish")}>
            Unpublish quiz
          </button>
        ) : (
          <button type="button" className={styles.button} disabled={busy} onClick={() => void change("publish")}>
            Save and publish quiz
          </button>
        )}
      </div>
    </form>
  );
}
