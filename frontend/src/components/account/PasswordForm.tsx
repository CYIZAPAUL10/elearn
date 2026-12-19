"use client";
import { useActionState, useEffect, useRef } from "react";
import { changePasswordAction } from "@/app/actions/password";
import ErrorSummary from "@/components/ui/ErrorSummary";
import FormField from "@/components/ui/FormField";
import SubmitButton from "@/components/ui/SubmitButton";
import SuccessMessage from "@/components/ui/SuccessMessage";
export default function PasswordForm({ forced = false }: { forced?: boolean }) {
  const [state, formAction] = useActionState(changePasswordAction, null);
  const summaryRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state?.errors || state?.message) summaryRef.current?.focus();
  }, [state]);
  return (
    <form action={formAction} noValidate>
      {forced ? <input type="hidden" name="forced" value="1" /> : null}
      <ErrorSummary
        ref={summaryRef}
        errors={state?.errors}
        message={state?.message}
        fieldIds={{
          currentPassword: "currentPassword",
          newPassword: "newPassword",
          confirmPassword: "confirmPassword",
        }}
      />
      <FormField
        id="currentPassword"
        name="currentPassword"
        type="password"
        label={forced ? "Temporary password you were given" : "Current password"}
        icon="lock"
        autoComplete="current-password"
        required
        error={state?.errors?.currentPassword?.[0]}
      />
      <FormField
        id="newPassword"
        name="newPassword"
        type="password"
        label="New password"
        icon="lock"
        autoComplete="new-password"
        required
        error={state?.errors?.newPassword?.[0]}
      />
      <FormField
        id="confirmPassword"
        name="confirmPassword"
        type="password"
        label="New password again"
        icon="lock"
        autoComplete="new-password"
        required
        error={state?.errors?.confirmPassword?.[0]}
      />
      <SubmitButton>{forced ? "Save and continue" : "Change my password"}</SubmitButton>
      {state?.success ? <SuccessMessage key={state.values?.at} message={state.success} /> : null}
    </form>
  );
}