"use client";

import { useActionState, useEffect, useRef } from "react";
import { inviteAction } from "@/app/actions/admin";
import ErrorSummary from "@/components/ui/ErrorSummary";
import FormField from "@/components/ui/FormField";
import styles from "@/components/ui/Form.module.css";
import SubmitButton from "@/components/ui/SubmitButton";
import SuccessMessage from "@/components/ui/SuccessMessage";

const ROLE_OPTIONS = [
  { value: "learner", label: "Learner" },
  { value: "instructor", label: "Instructor" },
  { value: "admin", label: "Admin" },
];

export default function InvitePeopleForm() {
  const [state, formAction, pending] = useActionState(inviteAction, null);
  const summaryRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (state?.errors || state?.message) summaryRef.current?.focus();
  }, [state]);

  const failed = Boolean(state?.errors || state?.message);
  const selected = failed
    ? (state?.values?.roles ?? "").split(",").filter(Boolean)
    : ["learner"];
  const rolesError = state?.errors?.roles?.[0];

  return (
    <form action={formAction} noValidate>
      {state?.success ? (
        <SuccessMessage key={state.values?.at} message={state.success} />
      ) : null}
      <ErrorSummary
        ref={summaryRef}
        errors={state?.errors}
        message={state?.message}
        fieldIds={{ email: "invite-email", roles: "role-learner" }}
      />
      <FormField
        id="invite-email"
        name="email"
        type="email"
        label="Email address"
        hint="We send the invitation to this address. The link works once and expires after 14 days."
        autoComplete="off"
        required
        defaultValue={state?.values?.email}
        error={state?.errors?.email?.[0]}
      />
      <fieldset className={styles.fieldset}>
        <legend className={styles.label}>Roles (required)</legend>
        {rolesError ? (
          <p id="roles-error" className={styles.error}>
            <span>Error: </span>
            {rolesError}
          </p>
        ) : null}
        {ROLE_OPTIONS.map((o) => (
          <div key={o.value} className={styles.check}>
            <input
              type="checkbox"
              id={`role-${o.value}`}
              name="roles"
              value={o.value}
              defaultChecked={selected.includes(o.value)}
              aria-describedby={rolesError ? "roles-error" : undefined}
            />
            <label htmlFor={`role-${o.value}`}>{o.label}</label>
          </div>
        ))}
      </fieldset>
      <SubmitButton pending={pending}>Send invitation</SubmitButton>
    </form>
  );
}