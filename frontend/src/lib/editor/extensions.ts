import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import TextAlign from "@tiptap/extension-text-align";
import Link from "@tiptap/extension-link";
import Table from "@tiptap/extension-table";
import TableRow from "@tiptap/extension-table-row";
import TableHeader from "@tiptap/extension-table-header";
import TableCell from "@tiptap/extension-table-cell";
import { Extension } from "@tiptap/core";
import { ALIGNMENTS, FONT_STEPS, HEADING_LEVELS } from "./format";

// Text size is stored as a step name, never as a free number.
const FontSize = Extension.create({
  name: "fontSize",
  addGlobalAttributes() {
    return [
      {
        types: ["paragraph"],
        attributes: {
          fontSize: {
            default: null,
            parseHTML: () => null,
            renderHTML: () => ({}),
          },
        },
      },
    ];
  },
});

// Everything the editor can make must also be something the server accepts.
// What is switched off here is switched off on purpose: see the lesson format.
export function lessonExtensions() {
  return [
    StarterKit.configure({
      heading: { levels: [...HEADING_LEVELS] },
      strike: false,
      codeBlock: false,
      horizontalRule: false,
      // Backspace right after an automatic change undoes it, which is what the shortcuts dialog says.
    }),
    Underline,
    TextAlign.configure({ types: ["heading", "paragraph"], alignments: [...ALIGNMENTS] }),
    FontSize,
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