"use client";

import { useActionState, useEffect, useRef } from "react";
import { deleteAccountAction } from "@/app/actions/delete-account";
import formStyles from "@/components/ui/Form.module.css";

export default function DeleteForm({ phrase, needsPassword }: { phrase: string; needsPassword: boolean }) {
  const [state, formAction] = useActionState(deleteAccountAction, null);
  const confirmRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const confirmError = state?.errors?.confirm?.[0];
  const passwordError = state?.errors?.password?.[0];

  useEffect(() => {
    if (confirmError) confirmRef.current?.focus();
    else if (passwordError) passwordRef.current?.focus();
    else if (state?.message) errorRef.current?.focus();
  }, [state, confirmError, passwordError]);

  return (
    <form action={formAction} noValidate>
      <div className={formStyles.field}>
        <label htmlFor="confirm" className={formStyles.label}>
          Type the words &ldquo;{phrase}&rdquo; to confirm
        </label>
        <input
          ref={confirmRef}
          id="confirm"
          name="confirm"
          type="text"
          autoComplete="off"
          className={formStyles.input}
          defaultValue={state?.values?.confirm ?? ""}
          aria-invalid={confirmError ? true : undefined}
          aria-describedby={confirmError ? "confirm-error" : undefined}
        />
        {confirmError ? (
          <p id="confirm-error" className={formStyles.error}>
            <span>Error: </span>
            {confirmError}
          </p>
        ) : null}
      </div>

      {needsPassword ? (
        <div className={formStyles.field}>
          <label htmlFor="password" className={formStyles.label}>
            Your password
          </label>
          <input
            ref={passwordRef}
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            className={formStyles.input}
            aria-invalid={passwordError ? true : undefined}
            aria-describedby={passwordError ? "password-error" : undefined}
          />
          {passwordError ? (
            <p id="password-error" className={formStyles.error}>
              <span>Error: </span>
              {passwordError}
            </p>
          ) : null}
        </div>
      ) : null}

      <button type="submit" className={`${formStyles.secondaryButton} ${formStyles.danger}`}>
        Delete my account permanently
      </button>
      {state?.message ? (
        <p ref={errorRef} tabIndex={-1} className={formStyles.error}>
          <span>Error: </span>
          {state.message}
        </p>
      ) : null}
    </form>
  );
}
