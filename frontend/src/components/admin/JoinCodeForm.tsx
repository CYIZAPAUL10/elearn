"use client";

import { useActionState, useEffect, useRef } from "react";
import { createJoinCodeAction } from "@/app/actions/admin";
import ErrorSummary from "@/components/ui/ErrorSummary";
import FormField from "@/components/ui/FormField";
import SubmitButton from "@/components/ui/SubmitButton";
import SuccessMessage from "@/components/ui/SuccessMessage";

export default function JoinCodeForm() {
  const [state, formAction, pending] = useActionState(createJoinCodeAction, null);
  const summaryRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (state?.errors || state?.message) summaryRef.current?.focus();
  }, [state]);

  const failed = Boolean(state?.errors || state?.message);

  return (
    <form action={formAction} noValidate>
      {state?.success ? (
        <SuccessMessage key={state.values?.at} message={state.success} />
      ) : null}
      <ErrorSummary
        ref={summaryRef}
        errors={state?.errors}
        message={state?.message}
        fieldIds={{ maxUses: "maxUses", expiresInDays: "expiresInDays" }}
      />
      <FormField
        id="maxUses"
        name="maxUses"
        label="How many people can use this code"
        hint="Enter a number from 1 to 1000."
        inputMode="numeric"
        autoComplete="off"
        required
        defaultValue={failed ? state?.values?.maxUses : "100"}
        error={state?.errors?.maxUses?.[0]}
      />
      <FormField
        id="expiresInDays"
        name="expiresInDays"
        label="Days until the code expires"
        hint="Enter a number from 1 to 90."
        inputMode="numeric"
        autoComplete="off"
        required
        defaultValue={failed ? state?.values?.expiresInDays : "30"}
        error={state?.errors?.expiresInDays?.[0]}
      />
      <SubmitButton pending={pending}>Create join code</SubmitButton>
    </form>
  );
}