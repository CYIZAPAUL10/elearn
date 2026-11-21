import type { Editor } from "@tiptap/core";

export type RibbonGroup = "Clipboard" | "Styles" | "Text" | "Paragraph" | "Insert";
export const RIBBON_GROUPS: readonly RibbonGroup[] = ["Clipboard", "Styles", "Text", "Paragraph", "Insert"];

export type RibbonCommand = {
  id: string;
  label: string;
  group: RibbonGroup;
  shortcutId?: string; // an id from SHORTCUTS
  toggle: boolean; // shown as pressed or not pressed
  native?: boolean; // Tiptap already binds the shortcut itself
  run: (ed: Editor) => void;
  active?: (ed: Editor) => boolean;
  can?: (ed: Editor) => boolean;
};

const chain = (ed: Editor) => ed.chain().focus();
const align = (value: string | null) => (ed: Editor) => {
  chain(ed).updateAttributes("paragraph", { textAlign: value }).run();
};
const isAligned = (value: string) => (ed: Editor) =>
  ed.isActive("paragraph") && ((ed.getAttributes("paragraph").textAlign as string | undefined) ?? "left") === value;
const heading = (level: 2 | 3 | 4): RibbonCommand => ({
  id: `heading${level}`,
  label: `Heading ${level}`,
  group: "Styles",
  shortcutId: `heading${level}`,
  toggle: true,
  native: true,
  run: (ed) => void chain(ed).toggleHeading({ level }).run(),
  active: (ed) => ed.isActive("heading", { level }),
});

export const COMMANDS: readonly RibbonCommand[] = [
  { id: "undo", label: "Undo", group: "Clipboard", shortcutId: "undo", toggle: false, native: true,
    run: (ed) => void chain(ed).undo().run(), can: (ed) => ed.can().undo() },
  { id: "redo", label: "Redo", group: "Clipboard", shortcutId: "redo", toggle: false, native: true,
    run: (ed) => void chain(ed).redo().run(), can: (ed) => ed.can().redo() },

  { id: "paragraph", label: "Normal paragraph", group: "Styles", shortcutId: "paragraph", toggle: true, native: true,
    run: (ed) => void chain(ed).setParagraph().run(), active: (ed) => ed.isActive("paragraph") },
  heading(2),
  heading(3),
  heading(4),
  { id: "quote", label: "Quote", group: "Styles", shortcutId: "quote", toggle: true, native: true,
    run: (ed) => void chain(ed).toggleBlockquote().run(), active: (ed) => ed.isActive("blockquote") },
  { id: "callout", label: "Callout", group: "Styles", toggle: true,
    run: (ed) => void chain(ed).toggleWrap("callout").run(), active: (ed) => ed.isActive("callout") },

  { id: "bold", label: "Bold", group: "Text", shortcutId: "bold", toggle: true, native: true,
    run: (ed) => void chain(ed).toggleBold().run(), active: (ed) => ed.isActive("bold") },
  { id: "italic", label: "Italic", group: "Text", shortcutId: "italic", toggle: true, native: true,
    run: (ed) => void chain(ed).toggleItalic().run(), active: (ed) => ed.isActive("italic") },
  { id: "underline", label: "Underline", group: "Text", shortcutId: "underline", toggle: true, native: true,
    run: (ed) => void chain(ed).toggleUnderline().run(), active: (ed) => ed.isActive("underline") },
  { id: "code", label: "Inline code", group: "Text", toggle: true,
    run: (ed) => void chain(ed).toggleCode().run(), active: (ed) => ed.isActive("code") },
  // Removes bold, italic, underline, code, links, text size and alignment. Headings and lists stay.
  { id: "clear", label: "Clear formatting", group: "Text", shortcutId: "clear", toggle: false,
    run: (ed) =>
      void chain(ed).unsetAllMarks().updateAttributes("paragraph", { fontSize: null, textAlign: null }).run() },

  { id: "bullets", label: "Bulleted list", group: "Paragraph", shortcutId: "bullets", toggle: true, native: true,
    run: (ed) => void chain(ed).toggleBulletList().run(), active: (ed) => ed.isActive("bulletList") },
  { id: "numbers", label: "Numbered list", group: "Paragraph", shortcutId: "numbers", toggle: true, native: true,
    run: (ed) => void chain(ed).toggleOrderedList().run(), active: (ed) => ed.isActive("orderedList") },
  { id: "indent", label: "Increase list indent", group: "Paragraph", shortcutId: "indent", toggle: false,
    run: (ed) => void chain(ed).sinkListItem("listItem").run(), can: (ed) => ed.can().sinkListItem("listItem") },
  { id: "outdent", label: "Decrease list indent", group: "Paragraph", shortcutId: "outdent", toggle: false,
    run: (ed) => void chain(ed).liftListItem("listItem").run(), can: (ed) => ed.can().liftListItem("listItem") },
  { id: "left", label: "Align left", group: "Paragraph", shortcutId: "left", toggle: true,
    run: align(null), active: isAligned("left") },
  { id: "center", label: "Centre", group: "Paragraph", shortcutId: "center", toggle: true,
    run: align("center"), active: isAligned("center") },
  { id: "right", label: "Align right", group: "Paragraph", shortcutId: "right", toggle: true,
    run: align("right"), active: isAligned("right") },
  { id: "justify", label: "Justify", group: "Paragraph", shortcutId: "justify", toggle: true,
    run: align("justify"), active: isAligned("justify") },

  { id: "table", label: "Insert table", group: "Insert", toggle: false,
    run: (ed) => void chain(ed).insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run() },
];