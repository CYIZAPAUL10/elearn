"use client";

import { useActionState, useEffect, useRef } from "react";
import { uploadCsvAction } from "@/app/actions/bulk";
import ErrorSummary from "@/components/ui/ErrorSummary";
import styles from "@/components/ui/Form.module.css";
import SubmitButton from "@/components/ui/SubmitButton";

export default function ImportForm() {
  const [state, formAction, pending] = useActionState(uploadCsvAction, null);
  const summaryRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (state?.errors || state?.message) summaryRef.current?.focus();
  }, [state]);

  const error = state?.errors?.file?.[0];
  const describedBy = ["file-hint", error ? "file-error" : null]
    .filter(Boolean)
    .join(" ");

  return (
    <form action={formAction} noValidate>
      <ErrorSummary
        ref={summaryRef}
        errors={state?.errors}
        message={state?.message}
        fieldIds={{ file: "file" }}
      />
      <div className={styles.field}>
        <label htmlFor="file" className={styles.label}>
          CSV file (required)
        </label>
        <p id="file-hint" className={styles.hint}>
          The first row must name the columns: email, and optionally role.
          Choose learner, instructor or admin for the role. If you leave the
          role out, the person becomes a learner. You can send up to 500 people
          at once.
        </p>
        {error ? (
          <p id="file-error" className={styles.error}>
            <span>Error: </span>
            {error}
          </p>
        ) : null}
        <input
          id="file"
          name="file"
          type="file"
          accept=".csv,text/csv"
          aria-required="true"
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={styles.input}
        />
      </div>
      <SubmitButton pending={pending}>Send invitations</SubmitButton>
    </form>
  );
}