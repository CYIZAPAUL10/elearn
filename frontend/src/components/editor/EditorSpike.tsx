"use client";

import { useEffect, useRef, useState } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import TextAlign from "@tiptap/extension-text-align";
import {
  Toolbar,
  Group,
  ToggleButton,
  Button,
  Separator,
  TooltipTrigger,
  Tooltip,
} from "react-aria-components";
import styles from "./EditorSpike.module.css";

const INITIAL_CONTENT = `
  <h2>Welcome to the lesson</h2>
  <p>This is a paragraph with <strong>bold</strong> and <em>italic</em> text.</p>
  <h3>Things to bring</h3>
  <ul>
    <li>A notebook</li>
    <li>A pen</li>
    <li>Your questions</li>
  </ul>
  <p>This is the closing paragraph.</p>
`;

function Tip({ children, tip }: { children: React.ReactNode; tip: string }) {
  return (
    <TooltipTrigger delay={400}>
      {children}
      <Tooltip className={styles.tooltip} offset={8}>
        {tip}
      </Tooltip>
    </TooltipTrigger>
  );
}

export default function EditorSpike({ nonce }: { nonce?: string }) {
  const [useTextboxRole, setUseTextboxRole] = useState(false);
  const [status, setStatus] = useState("");
  const toolbarRef = useRef<HTMLDivElement>(null);

  const editor = useEditor(
    {
      immediatelyRender: false,
      // The editor injects a small <style> element at runtime. Giving it the
      // request's CSP nonce lets the browser accept it without weakening the policy.
      injectCSS: true,
      injectNonce: nonce,
      extensions: [
        StarterKit.configure({ heading: { levels: [2, 3, 4] } }),
        Underline,
        TextAlign.configure({ types: ["heading", "paragraph"] }),
      ],
      content: INITIAL_CONTENT,
      editorProps: {
        attributes: {
          class: styles.content,
          ...(useTextboxRole
            ? {
                role: "textbox",
                "aria-multiline": "true",
                "aria-label": "Lesson content",
              }
            : {}),
        },
      },
    },
    [useTextboxRole, nonce],
  );

  // Alt+F10 jumps to the ribbon, Esc returns to the editor.
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.altKey && e.key === "F10") {
        e.preventDefault();
        toolbarRef.current
          ?.querySelector<HTMLElement>("button:not([disabled])")
          ?.focus();
      }
      if (
        e.key === "Escape" &&
        toolbarRef.current?.contains(document.activeElement)
      ) {
        editor?.commands.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [editor]);

  if (!editor) return <p>Loading editor…</p>;

  const say = (message: string) => setStatus(message);

  function toggle(
    label: string,
    run: () => void,
    isActive: () => boolean,
  ) {
    run();
    say(`${label} ${isActive() ? "on" : "off"}`);
  }

  return (
    <div>
      <label className={styles.roleToggle}>
        <input
          type="checkbox"
          checked={useTextboxRole}
          onChange={(e) => setUseTextboxRole(e.target.checked)}
        />{" "}
        Give the editor role=&quot;textbox&quot; (test variant B)
      </label>

      <Toolbar
        ref={toolbarRef}
        aria-label="Text formatting"
        className={styles.ribbon}
      >
        <Group aria-label="Clipboard" className={styles.group}>
          <Tip tip="Undo (Ctrl+Z)">
            <Button
              className={styles.btn}
              onPress={() => {
                editor.chain().focus().undo().run();
                say("Undone");
              }}
            >
              Undo
            </Button>
          </Tip>
          <Tip tip="Redo (Ctrl+Y)">
            <Button
              className={styles.btn}
              onPress={() => {
                editor.chain().focus().redo().run();
                say("Redone");
              }}
            >
              Redo
            </Button>
          </Tip>
        </Group>

        <Separator orientation="vertical" className={styles.separator} />

        <Group aria-label="Styles" className={styles.group}>
          <Tip tip="Normal paragraph">
            <ToggleButton
              className={styles.btn}
              isSelected={editor.isActive("paragraph")}
              onChange={() => {
                editor.chain().focus().setParagraph().run();
                say("Paragraph applied");
              }}
            >
              Paragraph
            </ToggleButton>
          </Tip>
          <Tip tip="Heading level 2">
            <ToggleButton
              className={styles.btn}
              isSelected={editor.isActive("heading", { level: 2 })}
              onChange={() =>
                toggle(
                  "Heading 2",
                  () => editor.chain().focus().toggleHeading({ level: 2 }).run(),
                  () => editor.isActive("heading", { level: 2 }),
                )
              }
            >
              Heading 2
            </ToggleButton>
          </Tip>
          <Tip tip="Heading level 3">
            <ToggleButton
              className={styles.btn}
              isSelected={editor.isActive("heading", { level: 3 })}
              onChange={() =>
                toggle(
                  "Heading 3",
                  () => editor.chain().focus().toggleHeading({ level: 3 }).run(),
                  () => editor.isActive("heading", { level: 3 }),
                )
              }
            >
              Heading 3
            </ToggleButton>
          </Tip>
        </Group>

        <Separator orientation="vertical" className={styles.separator} />

        <Group aria-label="Text" className={styles.group}>
          <Tip tip="Bold (Ctrl+B)">
            <ToggleButton
              className={styles.btn}
              isSelected={editor.isActive("bold")}
              onChange={() =>
                toggle(
                  "Bold",
                  () => editor.chain().focus().toggleBold().run(),
                  () => editor.isActive("bold"),
                )
              }
            >
              Bold
            </ToggleButton>
          </Tip>
          <Tip tip="Italic (Ctrl+I)">
            <ToggleButton
              className={styles.btn}
              isSelected={editor.isActive("italic")}
              onChange={() =>
                toggle(
                  "Italic",
                  () => editor.chain().focus().toggleItalic().run(),
                  () => editor.isActive("italic"),
                )
              }
            >
              Italic
            </ToggleButton>
          </Tip>
          <Tip tip="Underline (Ctrl+U)">
            <ToggleButton
              className={styles.btn}
              isSelected={editor.isActive("underline")}
              onChange={() =>
                toggle(
                  "Underline",
                  () => editor.chain().focus().toggleUnderline().run(),
                  () => editor.isActive("underline"),
                )
              }
            >
              Underline
            </ToggleButton>
          </Tip>
        </Group>

        <Separator orientation="vertical" className={styles.separator} />

        <Group aria-label="Paragraph" className={styles.group}>
          <Tip tip="Bulleted list">
            <ToggleButton
              className={styles.btn}
              isSelected={editor.isActive("bulletList")}
              onChange={() =>
                toggle(
                  "Bulleted list",
                  () => editor.chain().focus().toggleBulletList().run(),
                  () => editor.isActive("bulletList"),
                )
              }
            >
              Bullets
            </ToggleButton>
          </Tip>
          <Tip tip="Numbered list">
            <ToggleButton
              className={styles.btn}
              isSelected={editor.isActive("orderedList")}
              onChange={() =>
                toggle(
                  "Numbered list",
                  () => editor.chain().focus().toggleOrderedList().run(),
                  () => editor.isActive("orderedList"),
                )
              }
            >
              Numbers
            </ToggleButton>
          </Tip>
          <Tip tip="Align left">
            <ToggleButton
              className={styles.btn}
              isSelected={editor.isActive({ textAlign: "left" })}
              onChange={() => {
                editor.chain().focus().setTextAlign("left").run();
                say("Aligned left");
              }}
            >
              Left
            </ToggleButton>
          </Tip>
          <Tip tip="Center">
            <ToggleButton
              className={styles.btn}
              isSelected={editor.isActive({ textAlign: "center" })}
              onChange={() => {
                editor.chain().focus().setTextAlign("center").run();
                say("Centered");
              }}
            >
              Center
            </ToggleButton>
          </Tip>
        </Group>
      </Toolbar>

      <p role="status" className={styles.status}>
        {status}
      </p>

      <div role="group" aria-labelledby="editor-label" className={styles.editorWrap}>
        <span id="editor-label" className={styles.label}>
          Lesson content
        </span>
        <EditorContent editor={editor} />
      </div>

      <p className={styles.help}>
        Shortcuts: Alt+F10 jumps to the ribbon, Esc returns to the editor,
        Ctrl+B, Ctrl+I, Ctrl+U format text.
      </p>
    </div>
  );
}