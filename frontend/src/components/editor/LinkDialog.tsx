"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Editor } from "@tiptap/core";
import ErrorSummary from "@/components/ui/ErrorSummary";
import FormField from "@/components/ui/FormField";
import formStyles from "@/components/ui/Form.module.css";
import { checkLinkText, normaliseAddress } from "@/lib/editor/links";
import styles from "./Dialog.module.css";

type Props = { editor: Editor; open: boolean; onClose: () => void };
type Problems = { errors?: Record<string, string[]>; message?: string };

export default function LinkDialog({ editor, open, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog ref={ref} className={styles.dialog} aria-labelledby="link-title" onClose={onClose}>
      {open ? <LinkForm editor={editor} close={() => ref.current?.close()} /> : null}
    </dialog>
  );
}

function LinkForm({ editor, close }: { editor: Editor; close: () => void }) {
  // Read once, when the dialog opens: where the cursor is, and what is selected.
  const [ctx] = useState(() => {
    const { from, to, empty } = editor.state.selection;
    const inLink = editor.isActive("link");
    return {
      inLink,
      needsText: !inLink && empty,
      selectedText: !inLink && !empty ? editor.state.doc.textBetween(from, to, " ") : "",
      href: inLink ? String((editor.getAttributes("link").href as string | undefined) ?? "") : "",
    };
  });
  const [problems, setProblems] = useState<Problems>({});
  const warned = useRef(false);
  const summaryRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (problems.errors || problems.message) summaryRef.current?.focus();
  }, [problems]);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const address = normaliseAddress(String(fd.get("href") ?? ""));
    const text = String(fd.get("text") ?? "");
    const errors: Record<string, string[]> = {};
    let message: string | undefined;

    if ("error" in address) errors.href = [address.error];

    const shown = ctx.needsText ? text : ctx.selectedText;
    const check = ctx.inLink ? "ok" : checkLinkText(shown);
    if (ctx.needsText && check === "empty") {
      errors.text = ["Enter the text of the link, for example the name of the page."];
    } else if (check === "bare_address") {
      const msg = "The text of a link must describe where it goes. A web address does not.";
      if (ctx.needsText) errors.text = [msg];
      else message = `${msg} Change the selected text first, then add the link.`;
    } else if (check === "generic" && !warned.current && Object.keys(errors).length === 0) {
      warned.current = true;
      const msg = `“${shown.trim()}” does not tell people where the link goes. Change the text, or press Add link again to keep it.`;
      if (ctx.needsText) errors.text = [msg];
      else message = msg;
    }

    if (Object.keys(errors).length > 0 || message) {
      setProblems({ errors: Object.keys(errors).length > 0 ? errors : undefined, message });
      return;
    }
    if ("error" in address) return;

    const href = address.href;
    close(); // closes at once, so focus can return to the text before the change is made
    const chain = editor.chain().focus();
    if (ctx.inLink) chain.extendMarkRange("link").setLink({ href }).run();
    else if (ctx.needsText) {
      chain.insertContent({ type: "text", text: text.trim(), marks: [{ type: "link", attrs: { href } }] }).run();
    } else chain.setLink({ href }).run();
  }

  function remove() {
    close();
    editor.chain().focus().extendMarkRange("link").unsetLink().run();
  }

  return (
    <form onSubmit={onSubmit} noValidate>
      <h2 id="link-title">Insert or edit a link</h2>
      <ErrorSummary
        ref={summaryRef}
        errors={problems.errors}
        message={problems.message}
        fieldIds={{ href: "link-href", text: "link-text" }}
      />
      <FormField
        id="link-href"
        name="href"
        label="Web address"
        hint="Start with https://, http:// or mailto:"
        autoComplete="off"
        required
        defaultValue={ctx.href}
        error={problems.errors?.href?.[0]}
      />
      {ctx.needsText ? (
        <FormField
          id="link-text"
          name="text"
          label="Link text"
          hint="Describe where the link goes, for example “Course timetable”."
          autoComplete="off"
          required
          error={problems.errors?.text?.[0]}
        />
      ) : (
        <p>
          {ctx.inLink
            ? "The text of the link stays as it is."
            : `The selected text becomes the link: “${ctx.selectedText}”.`}
        </p>
      )}
      <div className={styles.actions}>
        <button type="submit" className={formStyles.button}>
          Add link
        </button>
        {ctx.inLink ? (
          <button type="button" className={formStyles.secondaryButton} onClick={remove}>
            Remove link
          </button>
        ) : null}
        <button type="button" className={formStyles.secondaryButton} onClick={close}>
          Cancel
        </button>
      </div>
    </form>
  );
}