"use client";

import type { RefObject } from "react";
import { plural } from "@/lib/editor/convert";
import type { CheckResponse } from "@/lib/editor/save-client";
import { SEVERITY_LABEL, describeLocation, type Issue, type Severity } from "@/lib/issues";
import styles from "./Panels.module.css";

const ORDER: Severity[] = ["error", "warning", "advisory"];

export function countIssues(issues: Issue[]): Record<Severity, number> {
  const c: Record<Severity, number> = { error: 0, warning: 0, advisory: 0 };
  for (const i of issues) c[i.severity] += 1;
  return c;
}

export function summarizeIssues(issues: Issue[]): string {
  const c = countIssues(issues);
  return `${plural(c.error, "problem", "problems")}, ${plural(c.warning, "warning", "warnings")}, ${plural(c.advisory, "piece of advice", "pieces of advice")}`;
}

type Props = {
  report: CheckResponse | null;
  checkedAt: number | null;
  shown: boolean;
  stale: boolean;
  busy: boolean;
  message: string;
  headingRef: RefObject<HTMLHeadingElement | null>;
  onCheck: () => void;
  onGoToIssue: (location: number[]) => void;
};

export default function CheckPanel({ report, checkedAt, shown, stale, busy, message, headingRef, onCheck, onGoToIssue }: Props) {
  const sorted = report ? [...report.issues].sort((a, b) => ORDER.indexOf(a.severity) - ORDER.indexOf(b.severity)) : [];
  const time = checkedAt ? new Date(checkedAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : "";

  return (
    <details className={styles.panel}>
      <summary>Accessibility check{report ? ` (${summarizeIssues(report.issues)})` : ""}</summary>
      <p>
        This checks the version of the lesson that is saved. If you have unsaved changes, pressing the button saves
        them first.
      </p>
      <button type="button" className={styles.goButton} aria-disabled={busy} onClick={() => !busy && onCheck()}>
        Check this lesson
      </button>
      <p role="status" className="visually-hidden">
        {message}
      </p>
      {message ? <p>{message}</p> : null}

      {shown && report ? (
        <section aria-labelledby="check-results-title">
          <h3 id="check-results-title" ref={headingRef} tabIndex={-1}>
            Check results{time ? ` (saved version, checked at ${time})` : ""}
          </h3>
          {stale ? <p>The text has changed since this check. Save and check again before using the Go to buttons.</p> : null}
          {sorted.length === 0 ? <p>Nothing found.</p> : null}
          <ul className={styles.list}>
            {sorted.map((issue, n) => (
              <li key={`${issue.rule}-${n}`} className={styles.issue}>
                <p>
                  <strong>{SEVERITY_LABEL[issue.severity]}:</strong> {issue.message}
                </p>
                <p>How to fix: {issue.fix}</p>
                {issue.location.length > 0 && !stale ? (
                  <button type="button" className={styles.goButton} onClick={() => onGoToIssue(issue.location)}>
                    Go to {describeLocation(issue.location).toLowerCase()}
                    <span className="visually-hidden">: {issue.message}</span>
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
          <p>{report.note}</p>
        </section>
      ) : null}
    </details>
  );
}