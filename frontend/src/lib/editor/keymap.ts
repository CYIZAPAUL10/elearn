import { Extension } from "@tiptap/core";
import { COMMANDS } from "./commands";
import { SHORTCUTS, toTiptapKey } from "./shortcuts";

export const LessonShortcuts = Extension.create({
  name: "lessonShortcuts",
  priority: 1000,
  addKeyboardShortcuts() {
    const map: Record<string, () => boolean> = {};
    for (const cmd of COMMANDS) {
      if (!cmd.shortcutId || cmd.native) continue;
      const shortcut = SHORTCUTS.find((s) => s.id === cmd.shortcutId);
      if (!shortcut) continue;
      map[toTiptapKey(shortcut.keys)] = () => {
        cmd.run(this.editor);
        return true;
      };
    }
    // Deliberately off, because they are not on the list: Tiptap's inline code
    // key (it clashes with Word's "centre" habit) and its second line-break key.
    map["Mod-e"] = () => true;
    map["Mod-Enter"] = () => true;
    return map;
  },
});