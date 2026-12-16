"use client";

import { useActionState, useEffect, useRef } from "react";
import { joinOrganizationAction } from "@/app/actions/membership";
import ErrorSummary from "@/components/ui/ErrorSummary";
import FormField from "@/components/ui/FormField";
import SubmitButton from "@/components/ui/SubmitButton";

export default function JoinOrgForm() {
  const [state, formAction, pending] = useActionState(joinOrganizationAction, null);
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
        fieldIds={{ code: "code" }}
      />
      <FormField
        id="code"
        name="code"
        label="Join code"
        icon="key"
        hint="Your organisation gives you this code. It looks like K7QM-4TWP. Capital letters and the dash do not matter."
        autoComplete="off"
        required
        defaultValue={state?.values?.code}
        error={state?.errors?.code?.[0]}
      />
      <SubmitButton pending={pending}>Join organisation</SubmitButton>
    </form>
  );
}