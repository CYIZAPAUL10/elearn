import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

// Marks the current match with a CSS class, so it shows even while focus is
// in the panel. Any change to the text clears it. Never an inline style.
export const findKey = new PluginKey<{ from: number; to: number } | null>("findCurrent");

export const FindHighlight = Extension.create({
  name: "findHighlight",
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: findKey,
        state: {
          init: () => null,
          apply(tr, value) {
            const meta = tr.getMeta(findKey);
            if (meta !== undefined) return meta;
            return tr.docChanged ? null : value;
          },
        },
        props: {
          decorations(state) {
            const v = findKey.getState(state);
            return v ? DecorationSet.create(state.doc, [Decoration.inline(v.from, v.to, { class: "find-current" })]) : DecorationSet.empty;
          },
        },
      }),
    ];
  },
});