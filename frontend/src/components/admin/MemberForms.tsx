"use client";
import { useActionState, useEffect, useRef } from "react";
import {
  createMemberAction,
  deleteMemberAction,
  setPasswordAction,
  updateDetailsAction,
} from "@/app/actions/members";
import ErrorSummary from "@/components/ui/ErrorSummary";
import formStyles from "@/components/ui/Form.module.css";
import FormField from "@/components/ui/FormField";
import SubmitButton from "@/components/ui/SubmitButton";
import SuccessMessage from "@/components/ui/SuccessMessage";
import type { FormState } from "@/lib/form-state";
import { ROLE_HELP, ROLE_LABEL, ROLE_ORDER } from "@/lib/people";
export const REMOVE_PHRASE = "delete this person";
function useSummaryFocus(state: FormState) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state?.errors || state?.message) ref.current?.focus();
  }, [state]);
  return ref;
}
function RoleChoices({ chosen, error }: { chosen: string[]; error?: string }) {
  return (
    <fieldset className={formStyles.fieldset}>
      <legend>Roles</legend>
      {error ? (
        <p id="roles-error" className={formStyles.error}>
          <span>Error: </span>
          {error}
        </p>
      ) : null}
      {ROLE_ORDER.map((r) => (
        <div key={r} className={formStyles.check}>
          <input
            type="checkbox"
            id={`role-${r}`}
            name="roles"
            value={r}
            defaultChecked={chosen.includes(r)}
            aria-describedby={`role-${r}-help`}
          />
          <label htmlFor={`role-${r}`}>
            {ROLE_LABEL[r]} <span id={`role-${r}-help`}>&ndash; {ROLE_HELP[r]}</span>
          </label>
        </div>
      ))}
    </fieldset>
  );
}
export function AddPersonForm() {
  const [state, formAction] = useActionState(createMemberAction, null);
  const summaryRef = useSummaryFocus(state);
  const chosen = state?.values?.roles !== undefined ? state.values.roles.split(",") : ["learner"];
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
          roles: "role-learner",
        }}
      />
      <FormField
        id="displayName"
        name="displayName"
        label="Name"
        icon="user"
        autoComplete="off"
        required
        defaultValue={state?.values?.displayName}
        error={state?.errors?.displayName?.[0]}
      />
      <FormField
        id="email"
        name="email"
        type="email"
        label="Email address (leave empty if the person has none)"
        autoComplete="off"
        defaultValue={state?.values?.email}
        error={state?.errors?.email?.[0]}
      />
      <FormField
        id="username"
        name="username"
        label="Username (only for a person without email)"
        autoComplete="off"
        defaultValue={state?.values?.username}
        error={state?.errors?.username?.[0]}
      />
      <RoleChoices chosen={chosen} error={state?.errors?.roles?.[0]} />
      <FormField
        id="password"
        name="password"
        type="password"
        label="Temporary password (at least 10 characters)"
        icon="lock"
        autoComplete="new-password"
        required
        error={state?.errors?.password?.[0]}
      />
      <FormField
        id="confirmPassword"
        name="confirmPassword"
        type="password"
        label="Temporary password again"
        icon="lock"
        autoComplete="new-password"
        required
        error={state?.errors?.confirmPassword?.[0]}
      />
      <SubmitButton>Add this person</SubmitButton>
    </form>
  );
}
export function DetailsForm({
  id,
  displayName,
  email,
  username,
}: {
  id: string;
  displayName: string;
  email: string;
  username: string;
}) {
  const [state, formAction] = useActionState(updateDetailsAction, null);
  const summaryRef = useSummaryFocus(state);
  return (
    <form action={formAction} noValidate>
      <input type="hidden" name="id" value={id} />
      <ErrorSummary
        ref={summaryRef}
        errors={state?.errors}
        message={state?.message}
        fieldIds={{ displayName: "d-displayName", email: "d-email", username: "d-username" }}
      />
      <FormField
        id="d-displayName"
        name="displayName"
        label="Name"
        icon="user"
        autoComplete="off"
        required
        defaultValue={state?.values?.displayName ?? displayName}
        error={state?.errors?.displayName?.[0]}
      />
      <FormField
        id="d-email"
        name="email"
        type="email"
        label="Email address"
        autoComplete="off"
        defaultValue={state?.values?.email ?? email}
        error={state?.errors?.email?.[0]}
      />
      <FormField
        id="d-username"
        name="username"
        label="Username"
        autoComplete="off"
        defaultValue={state?.values?.username ?? username}
        error={state?.errors?.username?.[0]}
      />
      <SubmitButton>Save details</SubmitButton>
      {state?.success ? <SuccessMessage key={state.values?.at} message={state.success} /> : null}
    </form>
  );
}
export function SetPasswordForm({ id }: { id: string }) {
  const [state, formAction] = useActionState(setPasswordAction, null);
  const summaryRef = useSummaryFocus(state);
  return (
    <form action={formAction} noValidate>
      <input type="hidden" name="id" value={id} />
      <ErrorSummary
        ref={summaryRef}
        errors={state?.errors}
        message={state?.message}
        fieldIds={{ password: "p-password", confirmPassword: "p-confirmPassword" }}
      />
      <FormField
        id="p-password"
        name="password"
        type="password"
        label="New temporary password (at least 10 characters)"
        icon="lock"
        autoComplete="new-password"
        required
        error={state?.errors?.password?.[0]}
      />
      <FormField
        id="p-confirmPassword"
        name="confirmPassword"
        type="password"
        label="New temporary password again"
        icon="lock"
        autoComplete="new-password"
        required
        error={state?.errors?.confirmPassword?.[0]}
      />
      <SubmitButton>Set temporary password</SubmitButton>
      {state?.success ? <SuccessMessage key={state.values?.at} message={state.success} /> : null}
    </form>
  );
}
export function DeleteMemberForm({ id }: { id: string }) {
  const [state, formAction] = useActionState(deleteMemberAction, null);
  const summaryRef = useSummaryFocus(state);
  return (
    <form action={formAction} noValidate>
      <input type="hidden" name="id" value={id} />
      <ErrorSummary
        ref={summaryRef}
        errors={state?.errors}
        message={state?.message}
        fieldIds={{ confirm: "confirm" }}
      />
      <FormField
        id="confirm"
        name="confirm"
        label={`Type the words \u201C${REMOVE_PHRASE}\u201D to confirm`}
        autoComplete="off"
        required
        defaultValue={state?.values?.confirm}
        error={state?.errors?.confirm?.[0]}
      />
      <button type="submit" className={`${formStyles.secondaryButton} ${formStyles.danger}`}>
        Delete this person permanently
      </button>
    </form>
  );
}
