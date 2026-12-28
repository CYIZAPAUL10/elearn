"use client";
import { useEffect, useMemo, useReducer } from "react";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  BetweenHorizontalEnd,
  BetweenHorizontalStart,
  BetweenVerticalEnd,
  BetweenVerticalStart,
  Bold,
  Code,
  Heading2,
  Heading3,
  Heading4,
  ImageIcon,
  IndentDecrease,
  IndentIncrease,
  Info,
  Italic,
  Keyboard,
  LinkIcon,
  List,
  ListOrdered,
  Pilcrow,
  Quote,
  Redo2,
  RemoveFormatting,
  Table,
  TableColumnsSplit,
  TableRowsSplit,
  Trash2,
  Type,
  Underline,
  Undo2,
  Video,
  type LucideIcon,
} from "lucide-react";
import { Button, Group, ToggleButton, Toolbar } from "react-aria-components";
import type { Editor } from "@tiptap/core";
import Icon from "@/components/ui/Icon";
import { COMMANDS, RIBBON_GROUPS, type RibbonCommand } from "@/lib/editor/commands";
import { FONT_STEPS } from "@/lib/editor/format";
import { SHORTCUTS, detectPlatform, formatKeys, type Platform } from "@/lib/editor/shortcuts";
import styles from "./Ribbon.module.css";
// Icons only decorate. Every button keeps its visible text and its full accessible name.
const ICONS: Record<string, LucideIcon> = {
  undo: Undo2,
  redo: Redo2,
  paragraph: Pilcrow,
  heading2: Heading2,
  heading3: Heading3,
  heading4: Heading4,
  quote: Quote,
  callout: Info,
  bold: Bold,
  italic: Italic,
  underline: Underline,
  code: Code,
  clear: RemoveFormatting,
  bullets: List,
  numbers: ListOrdered,
  indent: IndentIncrease,
  outdent: IndentDecrease,
  left: AlignLeft,
  center: AlignCenter,
  right: AlignRight,
  justify: AlignJustify,
  "heading-row": TableRowsSplit,
  "heading-column": TableColumnsSplit,
  "row-above": BetweenHorizontalEnd,
  "row-below": BetweenHorizontalStart,
  "column-before": BetweenVerticalEnd,
  "column-after": BetweenVerticalStart,
  "delete-row": Trash2,
  "delete-column": Trash2,
  "delete-table": Trash2,
};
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
  onOpenTable: () => void;
  onAnnounce: (text: string) => void;
};
export default function Ribbon({ editor, onOpenLink, onOpenHelp, onOpenImage, onOpenVideo, onOpenTable, onAnnounce }: Props) {
  function perform(cmd: RibbonCommand) {
    cmd.run(editor);
    if (cmd.announce) onAnnounce(cmd.announce(editor));
  }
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
            <span className={styles.groupTitle} aria-hidden="true">
              {group}
            </span>
            <div className={styles.groupButtons}>
              {COMMANDS.filter((c) => c.group === group).map((cmd) => {
                const glyph = ICONS[cmd.id];
                return cmd.toggle ? (
                  <ToggleButton
                    key={cmd.id}
                    className={styles.button}
                    aria-label={nameOf(cmd, platform)}
                    isSelected={cmd.active ? cmd.active(editor) : false}
                    isDisabled={cmd.can ? !cmd.can(editor) : false}
                    onChange={() => perform(cmd)}
                  >
                    {glyph ? <Icon icon={glyph} /> : null}
                    {cmd.label}
                  </ToggleButton>
                ) : (
                  <Button
                    key={cmd.id}
                    className={styles.button}
                    aria-label={nameOf(cmd, platform)}
                    isDisabled={cmd.can ? !cmd.can(editor) : false}
                    onPress={() => perform(cmd)}
                  >
                    {glyph ? <Icon icon={glyph} /> : null}
                    {cmd.label}
                  </Button>
                );
              })}
              {group === "Insert" ? (
                <>
                  <Button className={styles.button} isDisabled={editor.isActive("table")} onPress={onOpenTable}>
                    <Icon icon={Table} />
                    Insert table
                  </Button>
                  <Button
                    className={styles.button}
                    aria-label={withShortcut("Insert or edit a link", "link", platform)}
                    onPress={onOpenLink}
                  >
                    <Icon icon={LinkIcon} />
                    Link
                  </Button>
                  <Button className={styles.button} onPress={onOpenImage}>
                    <Icon icon={ImageIcon} />
                    Insert image
                  </Button>
                  <Button className={styles.button} onPress={onOpenVideo}>
                    <Icon icon={Video} />
                    Insert video
                  </Button>
                </>
              ) : null}
            </div>
          </Group>
        ))}
        <Group aria-label="Help" className={styles.group}>
          <span className={styles.groupTitle} aria-hidden="true">
            Help
          </span>
          <div className={styles.groupButtons}>
            <Button
              className={styles.button}
              aria-label={withShortcut("Keyboard shortcuts", "help", platform)}
              onPress={onOpenHelp}
            >
              <Icon icon={Keyboard} />
              Keyboard shortcuts
            </Button>
          </div>
        </Group>
      </Toolbar>
      <div className={styles.size}>
        <Icon icon={Type} />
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