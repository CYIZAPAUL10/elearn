"use client";

import { useEffect, useMemo, useReducer } from "react";
import { Button, Group, ToggleButton, Toolbar } from "react-aria-components";
import type { Editor } from "@tiptap/core";
import { COMMANDS, RIBBON_GROUPS, type RibbonCommand } from "@/lib/editor/commands";
import { FONT_STEPS } from "@/lib/editor/format";
import { SHORTCUTS, detectPlatform, formatKeys, type Platform } from "@/lib/editor/shortcuts";
import styles from "./Ribbon.module.css";

function withShortcut(label: string, shortcutId: string | undefined, platform: Platform) {
  const s = SHORTCUTS.find((x) => x.id === shortcutId);
  return s ? `${label} (${formatKeys(s.keys, platform)})` : label;
}
const nameOf = (cmd: RibbonCommand, platform: Platform) => withShortcut(cmd.label, cmd.shortcutId, platform);

type Props = {
  editor: Editor;
  onOpenLink: () => void;
  onOpenHelp: () => void;
  onOpenImage: () => void;
  onOpenVideo: () => void;
};

export default function Ribbon({ editor, onOpenLink, onOpenHelp, onOpenImage, onOpenVideo }: Props) {
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  const platform: Platform = useMemo(() => detectPlatform(navigator.platform), []);

  // Pressed states follow the cursor, so the ribbon redraws on every change and move.
  useEffect(() => {
    editor.on("transaction", refresh);
    return () => {
      editor.off("transaction", refresh);
    };
  }, [editor]);

  const size = (editor.getAttributes("paragraph").fontSize as string | undefined) ?? "16";

  return (
    <div
      className={styles.ribbon}
      onKeyDown={(e) => {
        // Esc in the ribbon returns to the text.
        if (e.key === "Escape") {
          e.preventDefault();
          editor.commands.focus();
        }
      }}
    >
      <Toolbar aria-label="Formatting" className={styles.toolbar}>
        {RIBBON_GROUPS.map((group) => (
          <Group key={group} aria-label={group} className={styles.group}>
            {COMMANDS.filter((c) => c.group === group).map((cmd) =>
              cmd.toggle ? (
                <ToggleButton
                  key={cmd.id}
                  className={styles.button}
                  aria-label={nameOf(cmd, platform)}
                  isSelected={cmd.active ? cmd.active(editor) : false}
                  onChange={() => cmd.run(editor)}
                >
                  {cmd.label}
                </ToggleButton>
              ) : (
                <Button
                  key={cmd.id}
                  className={styles.button}
                  aria-label={nameOf(cmd, platform)}
                  isDisabled={cmd.can ? !cmd.can(editor) : false}
                  onPress={() => cmd.run(editor)}
                >
                  {cmd.label}
                </Button>
              ),
            )}
            {group === "Insert" ? (
              <>
                <Button
                  className={styles.button}
                  aria-label={withShortcut("Insert or edit a link", "link", platform)}
                  onPress={onOpenLink}
                >
                  Link
                </Button>
                <Button className={styles.button} onPress={onOpenImage}>
                  Insert image
                </Button>
                <Button className={styles.button} onPress={onOpenVideo}>
                  Insert video
                </Button>
              </>
            ) : null}
          </Group>
        ))}
        <Group aria-label="Help" className={styles.group}>
          <Button
            className={styles.button}
            aria-label={withShortcut("Keyboard shortcuts", "help", platform)}
            onPress={onOpenHelp}
          >
            Keyboard shortcuts
          </Button>
        </Group>
      </Toolbar>

      <div className={styles.size}>
        <label htmlFor="text-size">Text size</label>
        <select
          id="text-size"
          value={size}
          onChange={(e) => {
            const v = e.target.value;
            editor.chain().focus().updateAttributes("paragraph", { fontSize: v === "16" ? null : v }).run();
          }}
        >
          {FONT_STEPS.map((s) => (
            <option key={s} value={s}>
              {s} points{s === "16" ? " (normal)" : ""}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}