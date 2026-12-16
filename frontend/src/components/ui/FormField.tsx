import { CircleAlert } from "lucide-react";
import FieldInput, { type FieldIcon } from "./FieldInput";
import Icon from "./Icon";
import styles from "./Form.module.css";
type Props = {
  id: string;
  name: string;
  label: string;
  type?: string;
  hint?: string;
  error?: string;
  defaultValue?: string;
  autoComplete?: string;
  required?: boolean;
  inputMode?: "numeric" | "text" | "email";
  icon?: FieldIcon;
};
export default function FormField({
  id,
  name,
  label,
  type = "text",
  hint,
  error,
  defaultValue,
  autoComplete,
  required,
  inputMode,
  icon,
}: Props) {
  const describedBy =
    [hint ? `${id}-hint` : null, error ? `${id}-error` : null]
      .filter(Boolean)
      .join(" ") || undefined;
  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.label}>
        {label}
        {required ? " (required)" : ""}
      </label>
      {hint ? (
        <p id={`${id}-hint`} className={styles.hint}>
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className={styles.error}>
          <Icon icon={CircleAlert} before />
          <span>Error: </span>
          {error}
        </p>
      ) : null}
      <FieldInput
        id={id}
        name={name}
        type={type}
        label={label}
        defaultValue={defaultValue}
        autoComplete={autoComplete}
        inputMode={inputMode}
        required={required}
        invalid={Boolean(error)}
        describedBy={describedBy}
        icon={icon}
      />
    </div>
  );
}