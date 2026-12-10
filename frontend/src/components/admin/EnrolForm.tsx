"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { enrolSelectedAction } from "@/app/actions/enrolment";
import adminStyles from "@/app/admin/admin.module.css";
import formStyles from "@/components/ui/Form.module.css";
import SuccessMessage from "@/components/ui/SuccessMessage";

export type Candidate = { id: string; name: string; signIn: string; withdrawn: boolean };

export default function EnrolForm({ courseId, candidates }: { courseId: string; candidates: Candidate[] }) {
  const [state, formAction, pending] = useActionState(enrolSelectedAction, null);
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const errorRef = useRef<HTMLParagraphElement>(null);
  const allRef = useRef<HTMLInputElement>(null);

  // People who were enrolled by the last save leave the list, so only count what is still shown.
  const selected = candidates.filter((c) => chosen.has(c.id)).length;
  const all = candidates.length > 0 && selected === candidates.length;

  useEffect(() => {
    if (allRef.current) allRef.current.indeterminate = selected > 0 && !all;
  }, [selected, all]);
  useEffect(() => {
    if (state?.message) errorRef.current?.focus();
  }, [state]);

  function toggle(id: string) {
    setChosen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  if (candidates.length === 0) {
    return (
      <>
        <p>Everybody in your organisation is already enrolled in this course.</p>
        {state?.success ? <SuccessMessage key={state.values?.at} message={state.success} /> : null}
      </>
    );
  }

  return (
    <form action={formAction}>
      <input type="hidden" name="courseId" value={courseId} />
      <fieldset className={adminStyles.fieldset}>
        <legend>Choose the people to enrol</legend>
        <div className={adminStyles.checkRow}>
          <input
            ref={allRef}
            id="select-all"
            type="checkbox"
            checked={all}
            onChange={() => setChosen(all ? new Set() : new Set(candidates.map((c) => c.id)))}
          />
          <label htmlFor="select-all">Select everybody in this list</label>
        </div>
        <div className={adminStyles.checkList}>
          {candidates.map((c) => (
            <div key={c.id} className={adminStyles.checkRow}>
              <input
                id={`person-${c.id}`}
                type="checkbox"
                name="userId"
                value={c.id}
                checked={chosen.has(c.id)}
                onChange={() => toggle(c.id)}
              />
              <label htmlFor={`person-${c.id}`}>
                {c.name}, {c.signIn}
                {c.withdrawn ? " (withdrawn earlier)" : ""}
              </label>
            </div>
          ))}
        </div>
      </fieldset>

      <p aria-live="polite">
        {selected} of {candidates.length} selected.
      </p>
      <button type="submit" className={formStyles.button}>
        {pending ? "Enrolling\u2026" : "Enrol selected people"}
      </button>

      {state?.success ? <SuccessMessage key={state.values?.at} message={state.success} /> : null}
      {state?.message ? (
        <p ref={errorRef} tabIndex={-1} className={formStyles.error}>
          <span>Error: </span>
          {state.message}
        </p>
      ) : null}
    </form>
  );
}