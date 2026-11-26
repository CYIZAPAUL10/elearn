import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import Link from "@tiptap/extension-link";
import Table from "@tiptap/extension-table";
import TableRow from "@tiptap/extension-table-row";
import TableHeader from "@tiptap/extension-table-header";
import TableCell from "@tiptap/extension-table-cell";
import { Extension, Node, mergeAttributes } from "@tiptap/core";
import { FONT_STEPS, HEADING_LEVELS } from "./format";
import { LessonShortcuts } from "./keymap";
import { FindHighlight } from "./find-highlight";
import { ImageBlock } from "./image-node";
import { VideoBlock } from "./video-node";

// Text size and alignment are shown through data attributes and CSS classes,
// never inline styles, which the page's security policy blocks.
const FontSize = Extension.create({
  name: "fontSize",
  addGlobalAttributes() {
    return [
      {
        types: ["paragraph"],
        attributes: {
          fontSize: {
            default: null,
            parseHTML: (el: HTMLElement) => el.getAttribute("data-font-size"),
            renderHTML: (attrs: Record<string, unknown>) =>
              attrs.fontSize ? { "data-font-size": String(attrs.fontSize) } : {},
          },
        },
      },
    ];
  },
});

const Align = Extension.create({
  name: "align",
  addGlobalAttributes() {
    return [
      {
        types: ["paragraph"],
        attributes: {
          textAlign: {
            default: null,
            parseHTML: (el: HTMLElement) => el.getAttribute("data-align"),
            renderHTML: (attrs: Record<string, unknown>) =>
              attrs.textAlign && attrs.textAlign !== "left" ? { "data-align": String(attrs.textAlign) } : {},
          },
        },
      },
    ];
  },
});

const Callout = Node.create({
  name: "callout",
  group: "block",
  content: "paragraph+",
  defining: true,
  parseHTML() {
    return [{ tag: "div[data-callout]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-callout": "", role: "note" }), 0];
  },
});

// Everything the editor can make must also be something the server accepts.
export function lessonExtensions() {
  return [
    LessonShortcuts,
    FindHighlight,
    StarterKit.configure({
      heading: { levels: [...HEADING_LEVELS] },
      strike: false,
      codeBlock: false,
      horizontalRule: false,
    }),
    Underline,
    Align,
    FontSize,
    Callout,
    ImageBlock,
    VideoBlock,
    Link.configure({
      openOnClick: false,
      autolink: false, // a bare web address as link text is a publish-blocking error
      linkOnPaste: false,
      protocols: ["http", "https", "mailto"],
      HTMLAttributes: { rel: "noopener noreferrer" },
    }),
    Table.configure({ resizable: false }),
    TableRow,
    TableHeader,
    TableCell,
  ];
}

export const SUPPORTED_FONT_STEPS = FONT_STEPS;