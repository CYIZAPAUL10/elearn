"use client";

import { useActionState, useEffect, useRef } from "react";
import { changeNameAction } from "@/app/actions/account";
import formStyles from "@/components/ui/Form.module.css";
import SubmitButton from "@/components/ui/SubmitButton";
import SuccessMessage from "@/components/ui/SuccessMessage";

export default function NameForm({ current }: { current: string }) {
  const [state, formAction] = useActionState(changeNameAction, null);
  const inputRef = useRef<HTMLInputElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const fieldError = state?.errors?.displayName?.[0];

  useEffect(() => {
    if (fieldError) inputRef.current?.focus();
    else if (state?.message) errorRef.current?.focus();
  }, [state, fieldError]);

  return (
    <form action={formAction} noValidate>
      <div className={formStyles.field}>
        <label htmlFor="displayName" className={formStyles.label}>
          Your name
        </label>
        <input
          ref={inputRef}
          id="displayName"
          name="displayName"
          type="text"
          autoComplete="name"
          className={formStyles.input}
          defaultValue={state?.values?.displayName ?? current}
          aria-invalid={fieldError ? true : undefined}
          aria-describedby={fieldError ? "displayName-error" : undefined}
        />
        {fieldError ? (
          <p id="displayName-error" className={formStyles.error}>
            <span>Error: </span>
            {fieldError}
          </p>
        ) : null}
      </div>
      <SubmitButton>Save my name</SubmitButton>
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