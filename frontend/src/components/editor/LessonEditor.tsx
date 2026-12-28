"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import { Selection } from "@tiptap/pm/state";
import {
  CONFLICT_TEXT,
  draftKey,
  initAutosave,
  reduce,
  resolveDraft,
  statusText,
  type AutosaveEffect,
  type AutosaveEvent,
  type AutosaveState,
  type DraftInfo,
} from "@/lib/editor/autosave";
import { contentKey, toEditorDoc, toStoredDoc } from "@/lib/editor/convert";
import { lessonExtensions } from "@/lib/editor/extensions";
import { buildOutline, editorIndexForStored, positionOfBlock, type OutlineItem } from "@/lib/editor/outline";
import { fetchCheck, fetchLesson, saveLesson, type CheckResponse } from "@/lib/editor/save-client";
import { detectPlatform, type Platform } from "@/lib/editor/shortcuts";
import CheckPanel, { summarizeIssues } from "./CheckPanel";
import styles from "./LessonEditor.module.css";
import LinkDialog from "./LinkDialog";
import OutlinePanel from "./OutlinePanel";
import Ribbon from "./Ribbon";
import ShortcutsDialog from "./ShortcutsDialog";
import FindPanel from "./FindPanel";
import ImageDialog from "./ImageDialog";
import { fetchImageUrls } from "@/lib/editor/save-client";
import VideoDialog from "./VideoDialog";
import TableDialog from "./TableDialog";

type Initial = { version: number; title: string; body: unknown };
type Props = { courseId: string; lessonId: string; csrfToken: string; initial: Initial; nonce?: string };
type StoredDraft = DraftInfo & { title: string; body: unknown };

function readDraft(key: string): StoredDraft | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const d = JSON.parse(raw) as StoredDraft;
    return typeof d?.baseVersion === "number" && typeof d?.key === "string" ? d : null;
  } catch {
    return null;
  }
}
function writeDraft(key: string, draft: StoredDraft) {
  try {
    window.localStorage.setItem(key, JSON.stringify(draft));
  } catch {
    // Storage can be full or switched off. Saving to the server still works.
  }
}
function clearDraft(key: string) {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

export default function LessonEditor({ courseId, lessonId, csrfToken, initial, nonce }: Props) {
  const storageKey = draftKey(courseId, lessonId);
  const [title, setTitle] = useState(initial.title);
  const [state, setState] = useState<AutosaveState>(() => initAutosave(initial.version));
  const [notes, setNotes] = useState<string[]>([]);
  const [draftOffer, setDraftOffer] = useState<{ kind: "offer_restore" | "offer_review"; draft: StoredDraft } | null>(null);
  const [serverCopy, setServerCopy] = useState<{ version: number; title: string; body: unknown } | null>(null);
  const [liveText, setLiveText] = useState("");
  const [linkOpen, setLinkOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [imageOpen, setImageOpen] = useState(false);
  const [videoOpen, setVideoOpen] = useState(false);
  const [tableOpen, setTableOpen] = useState(false);
  const [platform, setPlatform] = useState<Platform>("windows");

  const [outline, setOutline] = useState<OutlineItem[]>([]);
  const [check, setCheck] = useState<{ report: CheckResponse; at: number } | null>(null);
  const [checkShown, setCheckShown] = useState(false);
  const [checkStale, setCheckStale] = useState(false);
  const [checkBusy, setCheckBusy] = useState(false);
  const [checkMessage, setCheckMessage] = useState("");
  const [focusTick, setFocusTick] = useState(0);
  const [findOpen, setFindOpen] = useState(false);
  const [findTick, setFindTick] = useState(0);

  useEffect(() => setPlatform(detectPlatform(navigator.platform)), []);

  // Refs hold the latest values for timers and callbacks without re-creating them.
  const stateRef = useRef(state);
  const titleRef = useRef(title);
  const timerRef = useRef<number | null>(null);
  const lastSavedKey = useRef(contentKey(initial.body));
  const savedTitle = useRef(initial.title);
  const editorRef = useRef<ReturnType<typeof useEditor>>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const checkKeyRef = useRef<string | null>(null);
  const pendingCheck = useRef(false);
  const lastCheckedVersion = useRef<number | null>(null);
  const resultsHeadingRef = useRef<HTMLHeadingElement>(null);

  stateRef.current = state;
  titleRef.current = title;

  const editor = useEditor(
    {
      immediatelyRender: false,
      injectCSS: true,
      injectNonce: nonce,
      extensions: lessonExtensions(),
      content: toEditorDoc(initial.body),
      editorProps: {
        attributes: {
          class: styles.content,
          role: "textbox",
          "aria-multiline": "true",
          "aria-label": "Lesson text",
          "aria-describedby": "editor-status",
        },
      },
    },
    [],
  );
  editorRef.current = editor;

  const dispatch = useCallback(
    (event: AutosaveEvent) => {
      const step = reduce(stateRef.current, event);
      stateRef.current = step.state;
      setState(step.state);
      runEffects(step.effects);
    },
    // runEffects is defined below and only reads refs
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const currentContent = () => {
    const ed = editorRef.current;
    return ed ? toStoredDoc(ed.getJSON()) : null;
  };

  function runEffects(effects: AutosaveEffect[]) {
    for (const effect of effects) {
      if (effect.type === "wake") {
        if (timerRef.current !== null) window.clearTimeout(timerRef.current);
        const wait = Math.max(0, effect.at - Date.now());
        timerRef.current = window.setTimeout(() => dispatch({ type: "tick", now: Date.now() }), wait);
      } else {
        void performSave();
      }
    }
  }

  async function performSave() {
    const converted = currentContent();
    if (!converted) {
      // Never leave the status stuck on "Saving…"
      dispatch({ type: "failed", now: Date.now(), kind: "server" });
      return;
    }
    const sentRevision = stateRef.current.revision;
    const result = await saveLesson({
      courseId,
      lessonId,
      csrfToken,
      version: stateRef.current.version,
      title: titleRef.current,
      body: converted.doc,
    });

    if (result.ok) {
      lastSavedKey.current = contentKey(converted.doc);
      savedTitle.current = titleRef.current;
      // Only a copy that matches what was just saved is removed.
      const d = readDraft(storageKey);
      if (!d || d.key === lastSavedKey.current) clearDraft(storageKey);
      dispatch({ type: "saved", now: Date.now(), version: result.version, revision: sentRevision });
      return;
    }
    if (result.kind === "conflict") {
      const latest = await fetchLesson(courseId, lessonId);
      if (latest) setServerCopy(latest.lesson);
    }
    dispatch({ type: "failed", now: Date.now(), kind: result.kind });
  }

  // Moves the cursor to a top-level block and puts focus in the text, so a screen reader reads it.
  const jumpTo = useCallback((index: number) => {
    const ed = editorRef.current;
    if (!ed) return;
    const sizes: number[] = [];
    ed.state.doc.forEach((n) => sizes.push(n.nodeSize));
    if (index < 0 || index >= sizes.length) return;
    const pos = positionOfBlock(sizes, index);
    const { state: s, view } = ed;
    view.dispatch(s.tr.setSelection(Selection.near(s.doc.resolve(pos + 1))).scrollIntoView());
    ed.commands.focus();
  }, []);

  const goToIssue = useCallback(
    (location: number[]) => {
      const ed = editorRef.current;
      if (!ed || location.length === 0) return;
      const index = editorIndexForStored(ed.getJSON(), location[0]);
      if (index !== null) jumpTo(index);
    },
    [jumpTo],
  );

  // The accessibility check of the saved lesson. "announce" is true only when the author asked for it.
  const runCheck = useCallback(
    async (announce: boolean) => {
      if (announce) {
        setCheckBusy(true);
        setCheckMessage("Checking…");
      }
      const report = await fetchCheck(courseId, lessonId);
      if (announce) setCheckBusy(false);
      if (!report) {
        if (announce) setCheckMessage("The check could not be run. Please try again.");
        return;
      }
      const ed = editorRef.current;
      const current = ed ? contentKey(toStoredDoc(ed.getJSON()).doc) : null;
      checkKeyRef.current = lastSavedKey.current;
      setCheckStale(current !== null && current !== lastSavedKey.current);
      setCheck({ report, at: Date.now() });
      if (announce) {
        setCheckMessage(
          report.issues.length === 0
            ? "Check finished: nothing found."
            : `Check finished: ${summarizeIssues(report.issues)}.`,
        );
        setFocusTick((n) => n + 1);
      }
    },
    [courseId, lessonId],
  );

  function onCheckPressed() {
    setCheckShown(true);
    if (stateRef.current.dirty) {
      pendingCheck.current = true;
      setCheckMessage("Saving, then checking…");
      dispatch({ type: "saveNow", now: Date.now() });
      if (!stateRef.current.inFlight) {
        pendingCheck.current = false;
        setCheckMessage("The lesson cannot be saved right now, so it was not checked. See the status line.");
      }
    } else {
      void runCheck(true);
    }
  }

  // After a save the count refreshes quietly. A check the author asked for waits for the save.
  useEffect(() => {
    if (pendingCheck.current) {
      if (state.status === "saved") {
        pendingCheck.current = false;
        lastCheckedVersion.current = state.version;
        void runCheck(true);
      } else if (state.status === "blocked" || state.status === "conflict" || state.status === "retrying") {
        pendingCheck.current = false;
        setCheckMessage("The lesson could not be saved, so it was not checked.");
      }
      return;
    }
    if (state.status === "saved" && lastCheckedVersion.current !== state.version) {
      lastCheckedVersion.current = state.version;
      void runCheck(false);
    }
  }, [state.status, state.version, runCheck]);

  useEffect(() => {
    if (focusTick > 0) resultsHeadingRef.current?.focus();
  }, [focusTick]);

  // Edits: remember them on this device, tell the save logic, refresh the outline, list what was changed.
  useEffect(() => {
    if (!editor) return;
    setOutline(buildOutline(editor.getJSON()));
    const onUpdate = () => {
      const json = editor.getJSON();
      const converted = toStoredDoc(json);
      const key = contentKey(converted.doc);
      setNotes(converted.notes);
      setOutline(buildOutline(json));
      if (checkKeyRef.current !== null) setCheckStale(key !== checkKeyRef.current);
      writeDraft(storageKey, {
        baseVersion: stateRef.current.version,
        key,
        savedAt: Date.now(),
        title: titleRef.current,
        body: converted.doc,
      });
      dispatch({ type: "edited", now: Date.now(), problems: converted.problems });
    };
    editor.on("update", onUpdate);
    return () => {
      editor.off("update", onUpdate);
    };
  }, [editor, dispatch, storageKey]);

  // Leaving the editing area saves at once.
  useEffect(() => {
    if (!editor) return;
    const onBlur = () => dispatch({ type: "blurred", now: Date.now() });
    editor.on("blur", onBlur);
    return () => {
      editor.off("blur", onBlur);
    };
  }, [editor, dispatch]);

  // Ctrl+S (Command+S on a Mac) saves now. The browser's own "save page" is not wanted here.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "s") {
        e.preventDefault();
        dispatch({ type: "saveNow", now: Date.now() });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dispatch]);

  // Tab always leaves the text, so lists and tables can never trap keyboard focus.
  // Alt+F10 jumps to the ribbon. Esc in the ribbon is handled by the ribbon itself.
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const onTab = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (e.key === "Tab" && target?.closest?.('[contenteditable="true"]')) e.stopPropagation();
    };
    wrap.addEventListener("keydown", onTab, true);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F10" && e.altKey && wrap.contains(document.activeElement)) {
        e.preventDefault();
        wrap.querySelector<HTMLElement>('[role="toolbar"] button:not([disabled]):not([data-disabled])')?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      wrap.removeEventListener("keydown", onTab, true);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  // Ctrl+/ opens the shortcuts list. Ctrl+K opens the link dialog from the text or the ribbon.
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest?.("dialog")) return;
      if (e.key === "/" && !e.shiftKey) {
        e.preventDefault();
        setHelpOpen(true);
      } else if (
        e.key.toLowerCase() === "k" &&
        !e.shiftKey &&
        target?.closest?.('[contenteditable="true"], [role="toolbar"]')
      ) {
        e.preventDefault();
        setLinkOpen(true);
      }
            else if (
        e.key.toLowerCase() === "h" &&
        !e.shiftKey &&
        target?.closest?.('[contenteditable="true"], [role="toolbar"], [data-find-panel]')
      ) {
        e.preventDefault();
        setFindOpen(true);
        setFindTick((n) => n + 1);
      }
    };
    wrap.addEventListener("keydown", onKey, true);
    return () => wrap.removeEventListener("keydown", onKey, true);
  }, []);

  // The browser's own warning when leaving with unsaved work.
  useEffect(() => {
    const onLeave = (e: BeforeUnloadEvent) => {
      const s = stateRef.current;
      if (s.dirty || s.inFlight) e.preventDefault();
    };
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, []);

  // A copy kept on this device that the server does not have.
  useEffect(() => {
    const draft = readDraft(storageKey);
    const choice = resolveDraft({ version: initial.version, key: contentKey(initial.body) }, draft);
    if (draft && (choice === "offer_restore" || choice === "offer_review")) {
      setDraftOffer({ kind: choice, draft });
    } else if (draft) {
      clearDraft(storageKey);
    }
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, [storageKey, initial.version, initial.body]);

  // Said once by the live region.
  useEffect(() => {
    if (state.announcement) setLiveText(state.announcement.text);
  }, [state.announcement]);
    // Show images that are already in the lesson: the saved lesson holds ids, not addresses.
  useEffect(() => {
    if (!editor) return;
    let cancelled = false;
    void fetchImageUrls(courseId).then((map) => {
      if (cancelled || !map) return;
      const { state: s, view } = editor;
      const tr = s.tr;
      s.doc.descendants((node, pos) => {
        if (node.type.name === "image" && !node.attrs.src && map[node.attrs.assetId as string]) {
          tr.setNodeMarkup(pos, undefined, { ...node.attrs, src: map[node.attrs.assetId as string] });
        }
      });
      if (tr.docChanged) view.dispatch(tr.setMeta("addToHistory", false).setMeta("preventUpdate", true));
    });
    return () => {
      cancelled = true;
    };
  }, [editor, courseId]);

  function onTitleChange(value: string) {
    setTitle(value);
    titleRef.current = value;
    if (value.trim() === "") {
      dispatch({ type: "edited", now: Date.now(), problems: ["The lesson needs a title."] });
    } else if (editor) {
      dispatch({ type: "edited", now: Date.now(), problems: toStoredDoc(editor.getJSON()).problems });
    }
  }

  function restoreDraft() {
    if (!editor || !draftOffer) return;
    editor.commands.setContent(toEditorDoc(draftOffer.draft.body), true);
    setTitle(draftOffer.draft.title);
    titleRef.current = draftOffer.draft.title;
    setDraftOffer(null);
    editor.commands.focus();
  }
  function discardDraft() {
    clearDraft(storageKey);
    setDraftOffer(null);
    editor?.commands.focus();
  }

  function useServerVersion() {
    if (!editor || !serverCopy) return;
    editor.commands.setContent(toEditorDoc(serverCopy.body), false);
    setOutline(buildOutline(editor.getJSON()));
    setTitle(serverCopy.title);
    titleRef.current = serverCopy.title;
    lastSavedKey.current = contentKey(serverCopy.body);
    clearDraft(storageKey);
    dispatch({ type: "adoptServer", version: serverCopy.version });
    setServerCopy(null);
    editor.commands.focus();
  }
  function keepMine() {
    if (!serverCopy) return;
    dispatch({ type: "keepMine", now: Date.now(), version: serverCopy.version });
    setServerCopy(null);
  }

  const status = useMemo(() => statusText(state), [state]);

  return (
    <div className={styles.editor} ref={wrapRef}>
      <div className={styles.field}>
        <label htmlFor="lesson-title" className={styles.label}>
          Lesson title (required)
        </label>
        <input
          id="lesson-title"
          className={styles.titleInput}
          value={title}
          onChange={(e) => onTitleChange(e.target.value)}
          onBlur={() => dispatch({ type: "blurred", now: Date.now() })}
          autoComplete="off"
          aria-required="true"
        />
      </div>

      {draftOffer ? (
        <section role="region" aria-labelledby="draft-title" className={styles.panel}>
          <h2 id="draft-title">
            {draftOffer.kind === "offer_restore"
              ? "Unsaved work was found on this device"
              : "Unsaved work from an older version was found"}
          </h2>
          <p>
            {draftOffer.kind === "offer_restore"
              ? "You made changes that were not saved to the server. You can restore them."
              : "You made these changes before someone else saved a newer version of this lesson. Restoring them replaces what you see now; you can then review them before they are saved."}
          </p>
          <div className={styles.actions}>
            <button type="button" className={styles.button} onClick={restoreDraft}>
              Restore my unsaved work
            </button>
            <button type="button" className={styles.secondary} onClick={discardDraft}>
              Discard it
            </button>
          </div>
        </section>
      ) : null}

      {state.status === "conflict" ? (
        <section role="region" aria-labelledby="conflict-title" className={`${styles.panel} ${styles.alert}`}>
          <h2 id="conflict-title">Someone else saved a newer version</h2>
          <p>{CONFLICT_TEXT}</p>
          <div className={styles.actions}>
            <button type="button" className={styles.button} onClick={useServerVersion} disabled={!serverCopy}>
              Show the newer version
            </button>
            <button type="button" className={styles.secondary} onClick={keepMine} disabled={!serverCopy}>
              Keep my version
            </button>
          </div>
          <p>
            Showing the newer version replaces what you see with theirs. Keeping your version saves yours over
            theirs.
          </p>
        </section>
      ) : null}

      {notes.length > 0 ? (
        <section aria-labelledby="notes-title" className={styles.panel}>
          <h2 id="notes-title">What was changed</h2>
          <ul>
            {notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className={styles.areaWrap}>
        <span id="lesson-text-label" className={styles.label}>
          Lesson text
        </span>
        {editor ? (
          <>
            <Ribbon
              editor={editor}
              onOpenLink={() => setLinkOpen(true)}
              onOpenHelp={() => setHelpOpen(true)}
              onOpenImage={() => setImageOpen(true)}
              onOpenVideo={() => setVideoOpen(true)}
              onOpenTable={() => setTableOpen(true)}
              onAnnounce={setLiveText}
            />
            <EditorContent editor={editor} />
            <LinkDialog editor={editor} open={linkOpen} onClose={() => setLinkOpen(false)} />
            <TableDialog
              editor={editor}
              open={tableOpen}
              onClose={() => setTableOpen(false)}
              onAnnounce={setLiveText}
            />
            <ShortcutsDialog open={helpOpen} onClose={() => setHelpOpen(false)} platform={platform} />
             <ImageDialog
              editor={editor}
              open={imageOpen}
              onClose={() => setImageOpen(false)}
              courseId={courseId}
              csrfToken={csrfToken}
              onUploaded={() => undefined}
              onAnnounce={setLiveText}
            />
              <VideoDialog
              editor={editor}
              open={videoOpen}
              onClose={() => setVideoOpen(false)}
              courseId={courseId}
              csrfToken={csrfToken}
              onAnnounce={setLiveText}
            />
          </>
          
        ) : (
          <p>Loading the editor…</p>
        )}
      </div>

      <div className={styles.bar}>
        <button
          type="button"
          className={styles.button}
          onClick={() => dispatch({ type: "saveNow", now: Date.now() })}
          disabled={!state.dirty || state.inFlight || state.status === "conflict"}
        >
          Save now
        </button>
        <p id="editor-status" className={styles.status}>
          {status}
        </p>
      </div>

      <p className={styles.help}>
        Press Ctrl+S to save now. Everything is saved automatically 30 seconds after your first change and when you
        leave the text. Press Tab to leave the text area.
      </p>
      <div className={styles.panels}>
      {editor ? <FindPanel editor={editor} open={findOpen} onOpenChange={setFindOpen} focusTick={findTick} /> : null}
      <OutlinePanel items={outline} onGo={jumpTo} />
      <CheckPanel
        report={check?.report ?? null}
        checkedAt={check?.at ?? null}
        shown={checkShown}
        stale={checkStale}
        busy={checkBusy}
        message={checkMessage}
        headingRef={resultsHeadingRef}
        onCheck={onCheckPressed}
        onGoToIssue={goToIssue}
      />
      </div>

      {/* One polite message per event: Saved, Not saved, retrying, and so on. */}
      <p role="status" aria-live="polite" className="visually-hidden">
        {liveText}
      </p>
    </div>
  );
}