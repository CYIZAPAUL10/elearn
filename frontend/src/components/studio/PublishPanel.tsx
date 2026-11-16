"use client";

import { useActionState, useEffect, useRef } from "react";
import { publishCourseAction } from "@/app/actions/studio";
import styles from "@/app/studio/studio.module.css";
import formStyles from "@/components/ui/Form.module.css";
import SubmitButton from "@/components/ui/SubmitButton";
import {
  SEVERITY_LABEL,
  countBySeverity,
  describeLocation,
  filterBySeverity,
  type Issue,
  type PublishReport,
} from "@/lib/issues";

function IssueItem({ issue, showLocation }: { issue: Issue; showLocation: boolean }) {
  return (
    <li className={styles.issue}>
      <p>
        <strong>{SEVERITY_LABEL[issue.severity]}:</strong> {issue.message}
        {showLocation && issue.location.length > 0 ? ` (${describeLocation(issue.location)}.)` : ""}
      </p>
      <p>How to fix: {issue.fix}</p>
    </li>
  );
}

function IssueGroups({ report }: { report: PublishReport }) {
  return (
    <>
      {report.courseIssues.length > 0 ? (
        <div>
          <h4>The whole course</h4>
          <ul className={styles.issues}>
            {report.courseIssues.map((issue, n) => (
              <IssueItem key={n} issue={issue} showLocation={false} />
            ))}
          </ul>
        </div>
      ) : null}
      {report.lessons.map((l) => (
        <div key={l.lessonId}>
          <h4>
            {l.moduleTitle}: {l.lessonTitle}
          </h4>
          <ul className={styles.issues}>
            {l.issues.map((issue, n) => (
              <IssueItem key={n} issue={issue} showLocation />
            ))}
          </ul>
        </div>
      ))}
    </>
  );
}

const hasIssues = (r: PublishReport) => r.courseIssues.length + r.lessons.length > 0;

export default function PublishPanel({ courseId, idleLabel }: { courseId: string; idleLabel: string }) {
  const [state, formAction, pending] = useActionState(publishCourseAction, null);
  const panelRef = useRef<HTMLDivElement>(null);

  // Focus moves to the result, so a screen reader reads its heading first.
  useEffect(() => {
    if (state) panelRef.current?.focus();
  }, [state]);

  const report = state?.report;
  const blocked = state?.status === "blocked";
  const warn = state?.status === "warnings";
  const counts = report ? countBySeverity(report) : null;
  const advice = report ? filterBySeverity(report, "advisory") : null;

  const title = blocked
    ? "This course cannot be published yet"
    : warn
      ? "Read these warnings before you publish"
      : "We could not publish the course";

  return (
    <form action={formAction}>
      <input type="hidden" name="courseId" value={courseId} />
      <input type="hidden" name="phase" value={state?.status ?? ""} />

      {state ? (
        <div
          ref={panelRef}
          tabIndex={-1}
          role="region"
          aria-labelledby="publish-result-title"
          className={`${styles.panel} ${blocked || state.status === "error" ? styles.panelBlocked : ""}`}
        >
          <h3 id="publish-result-title">{title}</h3>
          <p>{state.message}</p>
          {blocked && report ? <IssueGroups report={filterBySeverity(report, "error")} /> : null}
          {blocked && counts && counts.warning + counts.advisory > 0 ? (
            <p>
              We also found {counts.warning} warning{counts.warning === 1 ? "" : "s"} and{" "}
              {counts.advisory} piece{counts.advisory === 1 ? "" : "s"} of advice. They are shown
              after the problems are fixed.
            </p>
          ) : null}
          {warn && report ? <IssueGroups report={filterBySeverity(report, "warning")} /> : null}
          {warn && advice && hasIssues(advice) ? (
            <details className={styles.details}>
              <summary>Advice that does not stop you from publishing</summary>
              <IssueGroups report={advice} />
            </details>
          ) : null}
        </div>
      ) : null}

      {warn ? (
        <div className={formStyles.check}>
          <input type="checkbox" id="acknowledge" name="acknowledge" />
          <label htmlFor="acknowledge">I have read these warnings and want to publish anyway</label>
        </div>
      ) : null}

      <SubmitButton pending={pending}>
        {warn ? "Publish with warnings" : blocked ? "Check again" : idleLabel}
      </SubmitButton>
    </form>
  );
}