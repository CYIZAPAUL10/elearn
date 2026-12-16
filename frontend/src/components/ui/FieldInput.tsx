"use client";
import { AtSign, Eye, EyeOff, KeyRound, Lock, Mail, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import Icon from "./Icon";
import styles from "./Form.module.css";
const ICONS = { mail: Mail, user: UserRound, at: AtSign, lock: Lock, key: KeyRound } as const;
export type FieldIcon = keyof typeof ICONS;
type Props = {
  id: string;
  name: string;
  type: string;
  label: string;
  defaultValue?: string;
  autoComplete?: string;
  inputMode?: "numeric" | "text" | "email";
  required?: boolean;
  invalid: boolean;
  describedBy?: string;
  icon?: FieldIcon;
};
/**
 * The text box of a form field. A leading icon is decoration only: the label above the box says
 * what the field is. A password box gets a Show/Hide button once the page's scripts have loaded.
 */
export default function FieldInput({
  id,
  name,
  type,
  label,
  defaultValue,
  autoComplete,
  inputMode,
  required,
  invalid,
  describedBy,
  icon,
}: Props) {
  const [ready, setReady] = useState(false);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    setReady(true);
  }, []);
  const isPassword = type === "password";
  const classes = [
    styles.input,
    invalid ? styles.inputError : "",
    icon ? styles.withIcon : "",
    isPassword ? styles.withToggle : "",
  ]
    .filter(Boolean)
    .join(" ");
  const input = (
    <input
      id={id}
      name={name}
      type={isPassword && shown ? "text" : type}
      defaultValue={defaultValue}
      autoComplete={autoComplete}
      inputMode={inputMode}
      aria-required={required || undefined}
      aria-invalid={invalid ? true : undefined}
      aria-describedby={describedBy}
      className={classes}
    />
  );
  if (!icon && !isPassword) return input;
  return (
    <div className={styles.inputWrap}>
      {icon ? (
        <span className={styles.leadingIcon} aria-hidden="true">
          <Icon icon={ICONS[icon]} />
        </span>
      ) : null}
      {input}
      {isPassword && ready ? (
        <button type="button" className={styles.toggle} onClick={() => setShown((s) => !s)}>
          <Icon icon={shown ? EyeOff : Eye} />
          {shown ? "Hide" : "Show"}
          <span className="visually-hidden"> {label.toLowerCase()}</span>
        </button>
      ) : null}
    </div>
  );
}