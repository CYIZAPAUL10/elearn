"use client";
import { useState } from "react";
import styles from "@/app/admin/admin.module.css";
import rs from "@/app/admin/reports/reports.module.css";
import StatusChip from "@/components/ui/StatusChip";
import {
  REPORT_STATE_LABEL,
  formatDay,
  sortLearners,
  type LearnerRow,
  type SortDir,
  type SortKey,
} from "@/lib/reports";
const COLUMNS: { key: SortKey; label: string }[] = [
  { key: "name", label: "Name" },
  { key: "state", label: "Status" },
  { key: "percent", label: "Progress" },
  { key: "enrolledAt", label: "Enrolled on" },
  { key: "completedAt", label: "Completed on" },
];
export default function LearnerTable({ rows, headingId }: { rows: LearnerRow[]; headingId: string }) {
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir }>({ key: "name", dir: "asc" });
  const sorted = sortLearners(rows, sort.key, sort.dir);
  const active = COLUMNS.find((c) => c.key === sort.key)!;
  function choose(key: SortKey) {
    setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" }));
  }
  const header = (key: SortKey, label: string) => {
    const on = sort.key === key;
    return (
      <th
        key={key}
        scope="col"
        aria-sort={on ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}
      >
        <button type="button" className={styles.sortButton} onClick={() => choose(key)}>
          {label}
          <span aria-hidden="true">{on ? (sort.dir === "asc" ? " \u25B2" : " \u25BC") : ""}</span>
        </button>
      </th>
    );
  };
  return (
    <>
      <p aria-live="polite">
        Sorted by {active.label.toLowerCase()}, {sort.dir === "asc" ? "ascending" : "descending"}.
      </p>
      <div role="region" aria-labelledby={headingId} tabIndex={0} className={styles.scroll}>
        <table className={styles.table}>
          <thead>
            <tr>
              {header("name", "Name")}
              <th scope="col">Signs in with</th>
              {COLUMNS.slice(1).map((c) => header(c.key, c.label))}
            </tr>
          </thead>
          <tbody>
            {sorted.map((r) => (
              <tr key={r.userId}>
                <td>{r.name}</td>
                <td>{r.signIn ?? "Not set"}</td>
                <td>
                  <StatusChip tone={r.completedAt ? "done" : r.percent > 0 ? "progress" : "new"}>
                    {REPORT_STATE_LABEL[r.state]}
                  </StatusChip>
                </td>
                <td>
                  {r.percent}% ({r.completedLessons + r.passedQuizzes} of {r.requiredLessons + r.requiredQuizzes} required items)
                  <progress className={rs.bar} max={100} value={r.percent} aria-hidden="true" />
                </td>
                <td>{formatDay(r.enrolledAt)}</td>
                <td>
                  {r.completedAt ? (
                    formatDay(r.completedAt)
                  ) : (
                    <>
                      <span aria-hidden="true">{"\u2014"}</span>
                      <span className={styles.visuallyHidden}>Not completed</span>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}