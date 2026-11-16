"use client";

import { useActionState, useEffect, useRef } from "react";
import ErrorSummary from "@/components/ui/ErrorSummary";
import FormField from "@/components/ui/FormField";
import SubmitButton from "@/components/ui/SubmitButton";
import type { FormState } from "@/lib/form-state";

type Props = {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  idPrefix: string;
  name: string;
  label: string;
  hint?: string;
  buttonLabel: string;
  hidden?: Record<string, string>;
  defaultValue?: string;
};

export default function SingleFieldForm({
  action,
  idPrefix,
  name,
  label,
  hint,
  buttonLabel,
  hidden,
  defaultValue,
}: Props) {
  const [state, formAction, pending] = useActionState(action, null);
  const summaryRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (state?.errors || state?.message) summaryRef.current?.focus();
  }, [state]);

  const id = `${idPrefix}-${name}`;

  return (
    <form action={formAction} noValidate>
      {Object.entries(hidden ?? {}).map(([key, value]) => (
        <input key={key} type="hidden" name={key} value={value} />
      ))}
      <ErrorSummary
        ref={summaryRef}
        errors={state?.errors}
        message={state?.message}
        fieldIds={{ [name]: id }}
      />
      <FormField
        id={id}
        name={name}
        label={label}
        hint={hint}
        autoComplete="off"
        required
        defaultValue={state?.values?.[name] ?? defaultValue}
        error={state?.errors?.[name]?.[0]}
      />
      <SubmitButton pending={pending}>{buttonLabel}</SubmitButton>
    </form>
  );
}