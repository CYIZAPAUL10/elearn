import { Node, mergeAttributes } from "@tiptap/core";

export const ImageBlock = Node.create({
  name: "image",
  group: "block",
  atom: true,
  selectable: true,
  draggable: false,
  addAttributes() {
    return {
      assetId: { default: null },
      alt: { default: "" },
      decorative: { default: false },
      src: { default: null }, // editor only; the converter drops it
    };
  },
  parseHTML() {
    return [{ tag: "img[data-asset-id]" }];
  },
  renderHTML({ node, HTMLAttributes }) {
    const a = node.attrs as { assetId: string; alt: string; decorative: boolean; src: string | null };
    return [
      "img",
      mergeAttributes(HTMLAttributes, {
        "data-asset-id": a.assetId,
        src: a.src ?? undefined,
        alt: a.decorative ? "" : a.alt,
      }),
    ];
  },
});