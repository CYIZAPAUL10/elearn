// The one list of keyboard and typing shortcuts. The editor is configured from
// it, the Keyboard shortcuts dialog shows it, and the tests check it. A shortcut
// that is not here must not work, which is the answer to "vague shortcuts".
// Mod is Ctrl on Windows and Command on a Mac.

export type Platform = "windows" | "mac";
export type ShortcutGroup = "Text" | "Styles" | "Paragraph" | "Insert" | "Editing" | "Navigation";
export type Shortcut = { id: string; group: ShortcutGroup; action: string; keys: string };
export type TypingRule = { id: string; typed: string; result: string };

export const GROUP_ORDER: readonly ShortcutGroup[] = [
  "Text",
  "Styles",
  "Paragraph",
  "Insert",
  "Editing",
  "Navigation",
];

export const SHORTCUTS: readonly Shortcut[] = [
  { id: "bold", group: "Text", action: "Bold", keys: "Mod+B" },
  { id: "italic", group: "Text", action: "Italic", keys: "Mod+I" },
  { id: "underline", group: "Text", action: "Underline", keys: "Mod+U" },
  { id: "clear", group: "Text", action: "Clear formatting", keys: "Mod+Space" },

  { id: "paragraph", group: "Styles", action: "Normal paragraph", keys: "Mod+Alt+0" },
  { id: "heading2", group: "Styles", action: "Heading 2", keys: "Mod+Alt+2" },
  { id: "heading3", group: "Styles", action: "Heading 3", keys: "Mod+Alt+3" },
  { id: "heading4", group: "Styles", action: "Heading 4", keys: "Mod+Alt+4" },
  { id: "quote", group: "Styles", action: "Quote", keys: "Mod+Shift+B" },

  { id: "bullets", group: "Paragraph", action: "Bulleted list", keys: "Mod+Shift+8" },
  { id: "numbers", group: "Paragraph", action: "Numbered list", keys: "Mod+Shift+7" },
  { id: "indent", group: "Paragraph", action: "Increase list indent", keys: "Mod+]" },
  { id: "outdent", group: "Paragraph", action: "Decrease list indent", keys: "Mod+[" },
  { id: "left", group: "Paragraph", action: "Align left", keys: "Mod+Shift+L" },
  { id: "center", group: "Paragraph", action: "Centre", keys: "Mod+Shift+E" },
  { id: "right", group: "Paragraph", action: "Align right", keys: "Mod+Shift+R" },
  { id: "justify", group: "Paragraph", action: "Justify", keys: "Mod+Shift+J" },

  { id: "link", group: "Insert", action: "Insert or edit a link", keys: "Mod+K" },

  { id: "undo", group: "Editing", action: "Undo", keys: "Mod+Z" },
  { id: "redo", group: "Editing", action: "Redo", keys: "Mod+Y" },
  { id: "redo2", group: "Editing", action: "Redo (alternative)", keys: "Mod+Shift+Z" },
  { id: "linebreak", group: "Text", action: "Line break", keys: "Shift+Enter" },
  { id: "save", group: "Editing", action: "Save now", keys: "Mod+S" },
  { id: "find", group: "Editing", action: "Find and replace", keys: "Mod+H" },
  { id: "ribbon", group: "Navigation", action: "Move to the ribbon", keys: "Alt+F10" },
  { id: "editor", group: "Navigation", action: "Return from the ribbon to the text", keys: "Esc" },
  { id: "help", group: "Navigation", action: "Show this list of shortcuts", keys: "Mod+/" },
];

// Typing shortcuts. They change text as you type, so they are listed too.
export const TYPING_RULES: readonly TypingRule[] = [
  { id: "heading2", typed: "## then a space", result: "Heading 2" },
  { id: "heading3", typed: "### then a space", result: "Heading 3" },
  { id: "heading4", typed: "#### then a space", result: "Heading 4" },
  { id: "bullets", typed: "-, * or + then a space", result: "Bulleted list" },
  { id: "numbers", typed: "1. then a space", result: "Numbered list" },
  { id: "quote", typed: "> then a space", result: "Quote" },
  { id: "bold", typed: "**text** or __text__", result: "Bold" },
  { id: "italic", typed: "*text* or _text_", result: "Italic" },
  { id: "code", typed: "`text` between backticks", result: "Inline code" },
];

export const UNDO_AUTOMATIC_FORMATTING =
  "To undo an automatic change, press Backspace straight after it, or use Undo.";

// Things people look for that are deliberately missing, so the dialog can say so.
export const NOT_AVAILABLE: readonly string[] = [
  "Strikethrough",
  "Code blocks",
  "Horizontal lines",
  "Links that appear by themselves when you type a web address. Use Insert or edit a link instead.",
  "Heading level 1. The lesson title is always the main heading.",
  "Merged table cells",
];

export function parseKeys(keys: string): { modifiers: string[]; key: string } {
  const parts = keys.split("+");
  return { modifiers: parts.slice(0, -1), key: parts[parts.length - 1] };
}

const NAMES: Record<Platform, Record<string, string>> = {
  windows: { Mod: "Ctrl", Alt: "Alt", Shift: "Shift" },
  mac: { Mod: "Command", Alt: "Option", Shift: "Shift" },
};

// Words, not symbols, so a screen reader reads them properly.
export function formatKeys(keys: string, platform: Platform): string {
  const { modifiers, key } = parseKeys(keys);
  return [...modifiers.map((m) => NAMES[platform][m] ?? m), key].join("+");
}

export function describeShortcut(s: Shortcut, platform: Platform): string {
  return `${s.action}: ${formatKeys(s.keys, platform)}`;
}

export function shortcutsByGroup(): { group: ShortcutGroup; shortcuts: Shortcut[] }[] {
  return GROUP_ORDER.map((group) => ({
    group,
    shortcuts: SHORTCUTS.filter((s) => s.group === group),
  }));
}

// Tiptap writes keys like "Mod-Shift-l": dashes, and lower case for letters.
export function toTiptapKey(keys: string): string {
  const { modifiers, key } = parseKeys(keys);
  return [...modifiers, key.length === 1 ? key.toLowerCase() : key].join("-");
}

export function detectPlatform(platform: string | undefined): Platform {
  return /Mac|iPhone|iPad/.test(platform ?? "") ? "mac" : "windows";
}