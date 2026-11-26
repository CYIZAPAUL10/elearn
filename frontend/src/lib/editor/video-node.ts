import { Node, mergeAttributes } from "@tiptap/core";

// In the editor a video is a labelled placeholder. The real player is shown to learners.
export const VideoBlock = Node.create({
  name: "video",
  group: "block",
  atom: true,
  selectable: true,
  draggable: false,
  addAttributes() {
    return { videoId: { default: null } };
  },
  parseHTML() {
    return [{ tag: "div[data-video-id]" }];
  },
  renderHTML({ node, HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, { "data-video-id": node.attrs.videoId, "data-video": "" }),
      "Video (its captions and transcript are checked when you publish)",
    ];
  },
});