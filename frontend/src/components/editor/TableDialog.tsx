"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Editor } from "@tiptap/core";
import ErrorSummary from "@/components/ui/ErrorSummary";
import FormField from "@/components/ui/FormField";
import formStyles from "@/components/ui/Form.module.css";
import { LIMITS } from "@/lib/editor/format";
import { insertTable, readCount, sizeText } from "@/lib/editor/table";
import styles from "./Dialog.module.css";

type Props = { editor: Editor; open: boolean; onClose: () => void; onAnnounce: (text: string) => void };

export default function TableDialog({ editor, open, onClose, onAnnounce }: Props) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog ref={ref} className={styles.dialog} aria-labelledby="table-title" onClose={onClose}>
      {open ? <TableForm editor={editor} close={() => ref.current?.close()} onAnnounce={onAnnounce} /> : null}
    </dialog>
  );
}

function TableForm({
  editor,
  close,
  onAnnounce,
}: {
  editor: Editor;
  close: () => void;
  onAnnounce: (text: string) => void;
}) {
  const [errors, setErrors] = useState<Record<string, string[]>>();
  const summaryRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (errors) summaryRef.current?.focus();
  }, [errors]);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const cols = readCount(String(fd.get("cols") ?? ""), "columns", 1, LIMITS.maxTableCols);
    const rows = readCount(String(fd.get("rows") ?? ""), "rows", 2, LIMITS.maxTableRows);
    if ("error" in cols || "error" in rows) {
      setErrors({
        ...("error" in cols ? { cols: [cols.error] } : {}),
        ...("error" in rows ? { rows: [rows.error] } : {}),
      });
      return;
    }
    const column = fd.get("headings") === "both";
    close(); // closes at once, so focus can return to the text before the change is made
    insertTable(editor, rows.value, cols.value, { row: true, column });
    onAnnounce(
      `Table added with ${sizeText(rows.value, cols.value)}. The first row${column ? " and the first column are" : " is"} for headings.`,
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate>
      <h2 id="table-title">Insert a table</h2>
      <ErrorSummary ref={summaryRef} errors={errors} fieldIds={{ cols: "table-cols", rows: "table-rows" }} />
      <FormField
        id="table-cols"
        name="cols"
        label="Number of columns"
        hint={`From 1 to ${LIMITS.maxTableCols}. Fewer columns are easier to read on a phone.`}
        inputMode="numeric"
        autoComplete="off"
        required
        defaultValue="3"
        error={errors?.cols?.[0]}
      />
      <FormField
        id="table-rows"
        name="rows"
        label="Number of rows"
        hint={`From 2 to ${LIMITS.maxTableRows}. Count the heading row too.`}
        inputMode="numeric"
        autoComplete="off"
        required
        defaultValue="4"
        error={errors?.rows?.[0]}
      />
      <fieldset className={formStyles.fieldset}>
        <legend className={formStyles.label}>Which cells are headings?</legend>
        <p id="table-headings-hint" className={formStyles.hint}>
          Screen readers read the heading with each cell, so people know what the cell means.
        </p>
        <div className={formStyles.check}>
          <input type="radio" id="table-head-row" name="headings" value="row" defaultChecked aria-describedby="table-headings-hint" />
          <label htmlFor="table-head-row">The first row</label>
        </div>
        <div className={formStyles.check}>
          <input type="radio" id="table-head-both" name="headings" value="both" aria-describedby="table-headings-hint" />
          <label htmlFor="table-head-both">The first row and the first column</label>
        </div>
      </fieldset>
      <div className={styles.actions}>
        <button type="submit" className={formStyles.button}>
          Insert table
        </button>
        <button type="button" className={formStyles.secondaryButton} onClick={close}>
          Cancel
        </button>
      </div>
    </form>
  );
}
