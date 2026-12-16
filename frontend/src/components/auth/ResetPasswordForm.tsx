"use client";

import { useActionState, useEffect, useRef } from "react";
import { resetPasswordAction } from "@/app/actions/auth";
import ErrorSummary from "@/components/ui/ErrorSummary";
import FormField from "@/components/ui/FormField";
import SubmitButton from "@/components/ui/SubmitButton";

export default function ResetPasswordForm() {
  const [state, formAction, pending] = useActionState(resetPasswordAction, null);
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
        fieldIds={{
          identifier: "identifier",
          code: "code",
          password: "password",
          confirmPassword: "confirmPassword",
        }}
      />
      <FormField
        id="identifier"
        name="identifier"
        label="Username or email address"
        icon="user"
        autoComplete="username"
        required
        defaultValue={state?.values?.identifier}
        error={state?.errors?.identifier?.[0]}
      />
      <FormField
        id="code"
        name="code"
        label="Reset code"
        icon="key"
        hint="Your organisation gives you this code. It looks like K7QM-4TWP-92BX. Capital letters and dashes do not matter."
        autoComplete="off"
        required
        defaultValue={state?.values?.code}
        error={state?.errors?.code?.[0]}
      />
      <FormField
        id="password"
        name="password"
        type="password"
        label="New password"
        icon="lock"
        hint="Use at least 10 characters. A few words in a row work well. You can paste, and password managers work here."
        autoComplete="new-password"
        required
        error={state?.errors?.password?.[0]}
      />
      <FormField
        id="confirmPassword"
        name="confirmPassword"
        type="password"
        label="Confirm new password"
        icon="lock"
        hint="Type the same password again."
        autoComplete="new-password"
        required
        error={state?.errors?.confirmPassword?.[0]}
      />
      <SubmitButton pending={pending}>Change password</SubmitButton>
    </form>
  );
}