"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef } from "react";
import { registerAction } from "@/app/actions/auth";
import ErrorSummary from "@/components/ui/ErrorSummary";
import FormField from "@/components/ui/FormField";
import SubmitButton from "@/components/ui/SubmitButton";

export default function RegisterForm() {
  const [state, formAction, pending] = useActionState(registerAction, null);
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
          displayName: "displayName",
          email: "email",
          username: "username",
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
        id="email"
        name="email"
        type="email"
        label="Email address"
        icon="mail"
        hint="If you do not have an email address, leave this empty and choose a username below."
        autoComplete="email"
        defaultValue={state?.values?.email}
        error={state?.errors?.email?.[0]}
      />
      <FormField
        id="username"
        name="username"
        label="Username"
        icon="at"
        hint="Only needed without an email address. Use 3 to 30 letters, numbers, dots, dashes or underscores."
        autoComplete="username"
        defaultValue={state?.values?.username}
        error={state?.errors?.username?.[0]}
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
      <p>
        Already have an account? <Link href="/login">Sign in</Link>
      </p>
    </form>
  );
}