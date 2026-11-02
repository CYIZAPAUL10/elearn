import type { Metadata } from "next";
import VideoPlayerSpike from "@/components/player/VideoPlayerSpike";

export const metadata: Metadata = { title: "Video player spike" };

export default function VideoSpikePage() {
  const src = process.env.NEXT_PUBLIC_SPIKE_VIDEO_URL;

  return (
    <>
      <h1>Video player spike</h1>
      {!src ? (
        <p role="status">
          No video URL is set. Add NEXT_PUBLIC_SPIKE_VIDEO_URL to
          frontend/.env.local and restart the dev server.
        </p>
      ) : null}

      <VideoPlayerSpike src={src} captionsSrc="/spike/captions.vtt" />

      <section aria-labelledby="transcript-heading">
        <h2 id="transcript-heading">Transcript</h2>
        <p>Welcome to this sample lesson.</p>
        <p>[A chart appears on the screen]</p>
        <p>
          These captions are a placeholder. Replace them with real captions for
          your video.
        </p>
      </section>
    </>
  );
}