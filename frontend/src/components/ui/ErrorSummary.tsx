"use client";

import styles from "./Form.module.css";

type Props = {
  errors?: Record<string, string[]>;
  message?: string;
  fieldIds: Record<string, string>;
  ref?: React.Ref<HTMLDivElement>;
};

export default function ErrorSummary({ errors, message, fieldIds, ref }: Props) {
  const items = Object.entries(errors ?? {}).flatMap(([field, msgs]) =>
    msgs.slice(0, 1).map((m) => ({ field, m })),
  );
  if (items.length === 0 && !message) return null;

  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="alert"
      aria-labelledby="error-summary-title"
      data-error-summary
      className={styles.summary}
    >
      <h2 id="error-summary-title">There is a problem</h2>
      {message ? <p>{message}</p> : null}
      {items.length > 0 ? (
        <ul>
          {items.map(({ field, m }) => {
            const target = fieldIds[field] ?? field;
            return (
              <li key={field}>
                <a
                  href={`#${target}`}
                  onClick={(e) => {
                    e.preventDefault();
                    document.getElementById(target)?.focus();
                  }}
                >
                  {m}
                </a>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}