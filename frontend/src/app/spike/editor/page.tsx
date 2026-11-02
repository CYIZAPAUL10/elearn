import type { Metadata } from "next";
import EditorSpike from "@/components/editor/EditorSpike";

export const metadata: Metadata = { title: "Editor spike" };

export default function EditorSpikePage() {
  return (
    <>
      <h1>Editor and ribbon spike</h1>
      <p>
        Throwaway page for testing the editor with screen readers. It is
        removed once the go/no-go decision is made.
      </p>
      <EditorSpike />
    </>
  );
}