"use client";

import { useActionState, useEffect, useRef } from "react";
import { createResetCodeAction } from "@/app/actions/admin";
import adminStyles from "@/app/admin/admin.module.css";
import formStyles from "@/components/ui/Form.module.css";
import SuccessMessage from "@/components/ui/SuccessMessage";

export default function ResetCodeForm({
  userId,
  name,
}: {
  userId: string;
  name: string;
}) {
  const [state, formAction, pending] = useActionState(createResetCodeAction, null);
  const errorRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (state?.message) errorRef.current?.focus();
  }, [state]);

  return (
    <form action={formAction}>
      <input type="hidden" name="userId" value={userId} />
      <button type="submit" className={adminStyles.linkButton}>
      {pending ? "Creating\u2026" : "Create reset code"}
        <span className={adminStyles.visuallyHidden}> for {name}</span>
      </button>
      {state?.success ? (
        <SuccessMessage key={state.values?.at} message={state.success} />
      ) : null}
      {state?.message ? (
        <p ref={errorRef} tabIndex={-1} className={formStyles.error}>
          <span>Error: </span>
          {state.message}
        </p>
      ) : null}
    </form>
  );
}