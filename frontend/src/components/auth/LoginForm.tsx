"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef } from "react";
import { loginAction } from "@/app/actions/auth";
import ErrorSummary from "@/components/ui/ErrorSummary";
import FormField from "@/components/ui/FormField";
import SubmitButton from "@/components/ui/SubmitButton";

export default function LoginForm() {
  const [state, formAction, pending] = useActionState(loginAction, null);
  const summaryRef = useRef<HTMLDivElement>(null);

  // Move focus to the error summary whenever a submit returns problems.
  useEffect(() => {
    if (state?.errors || state?.message) summaryRef.current?.focus();
  }, [state]);

  return (
    <form action={formAction} noValidate>
      <ErrorSummary
        ref={summaryRef}
        errors={state?.errors}
        message={state?.message}
        fieldIds={{ identifier: "identifier", password: "password" }}
      />
      <FormField
        id="identifier"
        name="identifier"
        label="Email or username"
        icon="user"
        autoComplete="username"
        required
        defaultValue={state?.values?.identifier}
        error={state?.errors?.identifier?.[0]}
      />
      <FormField
        id="password"
        name="password"
        type="password"
        label="Password"
        icon="lock"
        autoComplete="current-password"
        required
        error={state?.errors?.password?.[0]}
      />
      <SubmitButton pending={pending}>Sign in</SubmitButton>
      <p>
        New here? <Link href="/register">Create an account</Link>
      </p>
    </form>
  );
}