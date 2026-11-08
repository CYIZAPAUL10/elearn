import type { Metadata } from "next";
import { headers } from "next/headers";
import EditorSpike from "@/components/editor/EditorSpike";

export const metadata: Metadata = { title: "Editor spike" };

export default async function EditorSpikePage() {
  // The middleware creates a fresh CSP nonce for every request and passes it
  // along in this header. The editor needs it for the <style> element it injects.
  const nonce = (await headers()).get("x-nonce") ?? undefined;

  return (
    <>
      <h1>Editor and ribbon spike</h1>
      <p>
        Throwaway page for testing the editor with screen readers. It is
        removed once the go/no-go decision is made.
      </p>
      <EditorSpike nonce={nonce} />
    </>
  );
}