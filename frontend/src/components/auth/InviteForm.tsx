"use client";

import { useActionState, useEffect, useRef } from "react";
import { acceptInviteAction } from "@/app/actions/auth";
import ErrorSummary from "@/components/ui/ErrorSummary";
import FormField from "@/components/ui/FormField";
import SubmitButton from "@/components/ui/SubmitButton";

export default function InviteForm({ token }: { token: string }) {
  const [state, formAction, pending] = useActionState(acceptInviteAction, null);
  const summaryRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (state?.errors || state?.message) summaryRef.current?.focus();
  }, [state]);

  return (
    <form action={formAction} noValidate>
      <input type="hidden" name="token" value={token} />
      <ErrorSummary
        ref={summaryRef}
        errors={state?.errors}
        message={state?.message}
        fieldIds={{
          displayName: "displayName",
          password: "password",
          confirmPassword: "confirmPassword",
        }}
      />
      <FormField
        id="displayName"
        name="displayName"
        label="Your name"
        icon="user"
        autoComplete="name"
        required
        defaultValue={state?.values?.displayName}
        error={state?.errors?.displayName?.[0]}
      />
      <FormField
        id="password"
        name="password"
        type="password"
        label="Password"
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
        label="Confirm password"
        icon="lock"
        hint="Type the same password again."
        autoComplete="new-password"
        required
        error={state?.errors?.confirmPassword?.[0]}
      />
      <SubmitButton pending={pending}>Create account</SubmitButton>
    </form>
  );
}