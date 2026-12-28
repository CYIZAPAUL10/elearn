import { submitQuizAction } from "@/app/actions/learning";
import formStyles from "@/components/ui/Form.module.css";
import SubmitButton from "@/components/ui/SubmitButton";
import type { CurrentAttempt } from "@/lib/quiz";
import styles from "./Quiz.module.css";

type Props = { courseId: string; moduleId: string; attempt: CurrentAttempt };

export default function QuizForm({ courseId, moduleId, attempt }: Props) {
  const n = attempt.questions.length;
  return (
    <form id="quiz-form" action={submitQuizAction}>
      <input type="hidden" name="courseId" value={courseId} />
      <input type="hidden" name="moduleId" value={moduleId} />
      <input type="hidden" name="attemptId" value={attempt.id} />

      {attempt.questions.map((q, i) => {
        const saved = attempt.answers[q.id];
        const hint = `hint-${q.id}`;
        return (
          <fieldset key={q.id} className={styles.question} aria-describedby={hint}>
            <legend>
              <span className={styles.number}>Question {i + 1} of {n}.</span> {q.prompt}{" "}
              <span className={styles.points}>({q.points} {q.points === 1 ? "point" : "points"})</span>
            </legend>
            <input type="hidden" name={`t-${q.id}`} value={q.type} />

            {q.type === "single" ? (
              <>
                <p id={hint}>Choose one answer.</p>
                {q.options.map((o) => (
                  <div key={o.id} className={styles.choice}>
                    <input type="radio" id={`o-${q.id}-${o.id}`} name={`q-${q.id}`} value={o.id} defaultChecked={saved === o.id} />
                    <label htmlFor={`o-${q.id}-${o.id}`}>{o.text}</label>
                  </div>
                ))}
              </>
            ) : null}

            {q.type === "multiple" ? (
              <>
                <p id={hint}>Choose all the answers that apply.</p>
                {q.options.map((o) => (
                  <div key={o.id} className={styles.choice}>
                    <input
                      type="checkbox"
                      id={`o-${q.id}-${o.id}`}
                      name={`q-${q.id}`}
                      value={o.id}
                      defaultChecked={Array.isArray(saved) && saved.includes(o.id)}
                    />
                    <label htmlFor={`o-${q.id}-${o.id}`}>{o.text}</label>
                  </div>
                ))}
              </>
            ) : null}

            {q.type === "truefalse" ? (
              <>
                <p id={hint}>Choose true or false.</p>
                <div className={styles.choice}>
                  <input type="radio" id={`o-${q.id}-true`} name={`q-${q.id}`} value="true" defaultChecked={saved === true} />
                  <label htmlFor={`o-${q.id}-true`}>True</label>
                </div>
                <div className={styles.choice}>
                  <input type="radio" id={`o-${q.id}-false`} name={`q-${q.id}`} value="false" defaultChecked={saved === false} />
                  <label htmlFor={`o-${q.id}-false`}>False</label>
                </div>
              </>
            ) : null}

            {q.type === "short" ? (
              <>
                <p id={hint}>Type your answer.</p>
                <div className={formStyles.field}>
                  <label htmlFor={`a-${q.id}`} className={formStyles.label}>Your answer</label>
                  <input
                    type="text"
                    id={`a-${q.id}`}
                    name={`q-${q.id}`}
                    className={formStyles.input}
                    maxLength={500}
                    autoComplete="off"
                    defaultValue={typeof saved === "string" ? saved : ""}
                  />
                </div>
              </>
            ) : null}
          </fieldset>
        );
      })}

      <SubmitButton>Submit answers</SubmitButton>
    </form>
  );
}
