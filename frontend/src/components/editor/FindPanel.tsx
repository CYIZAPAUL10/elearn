"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { Editor } from "@tiptap/core";
import { TextSelection } from "@tiptap/pm/state";
import { plural } from "@/lib/editor/convert";
import { findAll, mapRange, nextIndex, type DocRange, type Segment } from "@/lib/editor/find";
import { findKey } from "@/lib/editor/find-highlight";
import styles from "./Panels.module.css";

type Props = { editor: Editor; open: boolean; onOpenChange: (open: boolean) => void; focusTick: number };

// Every match in the document. A match stays inside one block of text.
function allMatches(editor: Editor, query: string, matchCase: boolean): DocRange[] {
  const out: DocRange[] = [];
  editor.state.doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    let text = "";
    const segs: Segment[] = [];
    node.forEach((child, offset) => {
      segs.push({ textStart: text.length, docPos: pos + 1 + offset, length: child.nodeSize });
      text += child.isText ? (child.text ?? "") : "\n";
    });
    for (const r of findAll(text, query, matchCase)) {
      const d = mapRange(segs, r);
      if (d) out.push(d);
    }
    return false;
  });
  return out;
}

export default function FindPanel({ editor, open, onOpenChange, focusTick }: Props) {
  const [query, setQuery] = useState("");
  const [replacement, setReplacement] = useState("");
  const [matchCase, setMatchCase] = useState(false);
  const [message, setMessage] = useState("");
  const findRef = useRef<HTMLInputElement>(null);

  // Ctrl+H: fill Find from a short selection, and move focus to it.
  useEffect(() => {
    if (focusTick === 0) return;
    const { from, to } = editor.state.selection;
    if (to > from && to - from <= 100) {
      const t = editor.state.doc.textBetween(from, to, " ");
      if (t.trim()) setQuery(t);
    }
    findRef.current?.focus();
  }, [focusTick, editor]);

  function select(r: DocRange) {
    const { state, view } = editor;
    view.dispatch(
      state.tr.setSelection(TextSelection.create(state.doc, r.from, r.to)).setMeta(findKey, r).scrollIntoView(),
    );
  }
  function clearHighlight() {
    editor.view.dispatch(editor.state.tr.setMeta(findKey, null));
  }
  function textOf(r: DocRange) {
    return editor.state.doc.textBetween(r.from, r.to, " ");
  }

  function go(dir: "next" | "prev") {
    const ms = allMatches(editor, query, matchCase);
    if (ms.length === 0) {
      clearHighlight();
      setMessage("No matches.");
      return;
    }
    const { from, to } = editor.state.selection;
    const i = nextIndex(ms, from, to, dir);
    select(ms[i]);
    setMessage(`Match ${i + 1} of ${ms.length}: ${textOf(ms[i])}`);
  }

  function replaceOne() {
    const ms = allMatches(editor, query, matchCase);
    if (ms.length === 0) {
      setMessage("No matches.");
      return;
    }
    const { from, to } = editor.state.selection;
    const current = ms.find((m) => m.from === from && m.to === to);
    if (!current) {
      go("next");
      return;
    }
    editor.view.dispatch(editor.state.tr.insertText(replacement, current.from, current.to));
    const after = allMatches(editor, query, matchCase);
    if (after.length === 0) {
      setMessage("Replaced. No more matches.");
      return;
    }
    const end = current.from + replacement.length;
    const i = nextIndex(after, end, end, "next");
    select(after[i]);
    setMessage(`Replaced. ${after.length} left. Match ${i + 1} of ${after.length}: ${textOf(after[i])}`);
  }

  function replaceAll() {
    const ms = allMatches(editor, query, matchCase);
    if (ms.length === 0) {
      setMessage("No matches.");
      return;
    }
    // From the end backwards, in one step, so earlier positions stay valid and Undo undoes it all.
    const tr = editor.state.tr;
    for (const r of [...ms].reverse()) tr.insertText(replacement, r.from, r.to);
    editor.view.dispatch(tr.setMeta(findKey, null));
    setMessage(`Replaced ${plural(ms.length, "match", "matches")}.`);
  }

  function onFindKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Enter") return;
    e.preventDefault();
    go(e.shiftKey ? "prev" : "next");
  }
  function onReplaceKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Enter") return;
    e.preventDefault();
    replaceOne();
  }

  return (
    <details
      className={styles.panel}
      open={open}
      data-find-panel=""
      onToggle={(e) => {
        const o = (e.currentTarget as HTMLDetailsElement).open;
        onOpenChange(o);
        if (!o) clearHighlight();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          editor.commands.focus();
        }
      }}
    >
      <summary>Find and replace</summary>
      <div className={styles.field}>
        <label htmlFor="find-text">Find</label>
        <input
          id="find-text"
          ref={findRef}
          className={styles.input}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onFindKey}
          autoComplete="off"
        />
      </div>
      <div className={styles.field}>
        <label htmlFor="replace-text">Replace with</label>
        <input
          id="replace-text"
          className={styles.input}
          value={replacement}
          onChange={(e) => setReplacement(e.target.value.replace(/[\r\n]+/g, " "))}
          onKeyDown={onReplaceKey}
          autoComplete="off"
        />
      </div>
      <div className={styles.field}>
        <input id="find-case" type="checkbox" checked={matchCase} onChange={(e) => setMatchCase(e.target.checked)} />{" "}
        <label htmlFor="find-case">Match case</label>
      </div>
      <div className={styles.row}>
        <button type="button" className={styles.goButton} onClick={() => go("next")}>
          Find next
        </button>
        <button type="button" className={styles.goButton} onClick={() => go("prev")}>
          Find previous
        </button>
        <button type="button" className={styles.goButton} onClick={replaceOne}>
          Replace
        </button>
        <button type="button" className={styles.goButton} onClick={replaceAll}>
          Replace all
        </button>
      </div>
      <p role="status">{message}</p>
      <p>Enter in Find goes to the next match. Shift+Enter goes to the previous one. Esc returns to the text.</p>
    </details>
  );
}