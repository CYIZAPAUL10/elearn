"use client";

import { useActionState, useEffect, useRef } from "react";
import { forgotPasswordAction } from "@/app/actions/auth";
import ErrorSummary from "@/components/ui/ErrorSummary";
import FormField from "@/components/ui/FormField";
import SubmitButton from "@/components/ui/SubmitButton";

export default function ForgotPasswordForm() {
  const [state, formAction, pending] = useActionState(forgotPasswordAction, null);
  const summaryRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (state?.errors || state?.message) summaryRef.current?.focus();
  }, [state]);

  return (
    <form action={formAction} noValidate>
      <ErrorSummary
        ref={summaryRef}
        errors={state?.errors}
        message={state?.message}
        fieldIds={{ identifier: "identifier" }}
      />
      <FormField
        id="identifier"
        name="identifier"
        label="Email address or username"
        icon="user"
        autoComplete="username"
        required
        defaultValue={state?.values?.identifier}
        error={state?.errors?.identifier?.[0]}
      />
      <SubmitButton pending={pending}>Send the link</SubmitButton>
    </form>
  );
}
