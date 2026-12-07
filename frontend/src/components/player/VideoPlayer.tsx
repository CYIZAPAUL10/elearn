"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { getEditorCsrfToken } from "@/app/actions/editor";
import { reachedThreshold } from "@/lib/lesson/completion";
import styles from "./VideoPlayer.module.css";

type Props = {
  src: string;
  captionsSrc: string | null;
  transcript: string;
  visualDescription: string;
  label: string;
  // Set only when the lesson has exactly one video and is not complete yet.
  autoComplete?: { courseId: string; lessonId: string } | null;
};

const fmt = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
function speak(t: number) {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${m ? `${m} ${m === 1 ? "minute" : "minutes"} ` : ""}${s} ${s === 1 ? "second" : "seconds"}`;
}

export default function VideoPlayer({ src, captionsSrc, transcript, visualDescription, label, autoComplete }: Props) {
  const router = useRouter();
  const ref = useRef<HTMLVideoElement>(null);
  const sent = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [captionsOn, setCaptionsOn] = useState(true);
  const [error, setError] = useState(false);
  const [done, setDone] = useState("");

  useEffect(() => {
    const track = ref.current?.textTracks[0];
    if (track) track.mode = captionsOn ? "showing" : "hidden";
  }, [captionsOn]);

  // At 90% of the runtime the lesson is marked complete, once. The manual button stays available.
  async function complete() {
    if (!autoComplete || sent.current) return;
    sent.current = true;
    try {
      const token = await getEditorCsrfToken();
      if (!token) return;
      const res = await fetch(
        `/api/me/courses/${autoComplete.courseId}/lessons/${autoComplete.lessonId}/complete`,
        {
          method: "POST",
          credentials: "same-origin",
          headers: { "content-type": "application/json", "x-csrf-token": token },
          body: JSON.stringify({ auto: true }),
        },
      );
      if (res.ok) {
        setDone("You have watched most of this video, so the lesson was marked as complete.");
        router.refresh();
      } else sent.current = false;
    } catch {
      sent.current = false;
    }
  }

  async function toggle() {
    const v = ref.current;
    if (!v) return;
    if (v.paused) {
      try {
        await v.play();
      } catch {
        setError(true);
      }
    } else v.pause();
  }

  return (
    <div className={styles.player}>
      <video
        ref={ref}
        className={styles.video}
        src={src}
        preload="metadata"
        aria-label={label}
        onLoadedMetadata={(e) => {
          setDuration(e.currentTarget.duration);
          setError(false);
        }}
        onTimeUpdate={(e) => {
          const t = e.currentTarget.currentTime;
          setCurrent(t);
          if (reachedThreshold(t, e.currentTarget.duration)) void complete();
        }}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onError={() => setError(true)}
      >
        {captionsSrc ? <track kind="captions" src={captionsSrc} srcLang="en" label="English" default /> : null}
      </video>

      {error ? (
        <div role="alert" className={styles.error}>
          <p>The video could not be loaded. The transcript below has the same information.</p>
          <button type="button" className={styles.btn} onClick={() => ref.current?.load()}>
            Try again
          </button>
        </div>
      ) : null}

      <p role="status">{done}</p>

      <div role="group" aria-label="Video controls" className={styles.controls}>
        <button type="button" className={styles.btn} onClick={toggle}>
          {playing ? "Pause" : "Play"}
        </button>
        <label className={styles.slider}>
          <span>Seek</span>
          <input
            type="range"
            min={0}
            max={duration || 0}
            step={1}
            value={Math.min(current, duration || 0)}
            aria-valuetext={`${speak(current)} of ${speak(duration)}`}
            onChange={(e) => {
              if (ref.current) ref.current.currentTime = Number(e.target.value);
              setCurrent(Number(e.target.value));
            }}
          />
        </label>
        <span className={styles.time}>
          {fmt(current)} / {fmt(duration)}
        </span>
        <button
          type="button"
          className={styles.btn}
          aria-pressed={muted}
          onClick={() => {
            const next = !muted;
            setMuted(next);
            if (ref.current) ref.current.muted = next;
          }}
        >
          Mute
        </button>
        <label className={styles.slider}>
          <span>Volume</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.1}
            value={volume}
            aria-valuetext={`${Math.round(volume * 100)} percent`}
            onChange={(e) => {
              const v = Number(e.target.value);
              setVolume(v);
              if (ref.current) ref.current.volume = v;
            }}
          />
        </label>
        {captionsSrc ? (
          <button type="button" className={styles.btn} aria-pressed={captionsOn} onClick={() => setCaptionsOn((o) => !o)}>
            Captions
          </button>
        ) : null}
        <label className={styles.select}>
          <span>Speed</span>
          <select
            defaultValue={1}
            onChange={(e) => {
              if (ref.current) ref.current.playbackRate = Number(e.target.value);
            }}
          >
            <option value={0.75}>0.75x</option>
            <option value={1}>1x (normal)</option>
            <option value={1.25}>1.25x</option>
            <option value={1.5}>1.5x</option>
            <option value={2}>2x</option>
          </select>
        </label>
      </div>

      {visualDescription ? (
        <details className="lesson-video-details">
          <summary>What the video shows</summary>
          <p className="lesson-transcript">{visualDescription}</p>
        </details>
      ) : null}
      {transcript ? (
        <details className="lesson-video-details">
          <summary>Transcript</summary>
          <p className="lesson-transcript">{transcript}</p>
        </details>
      ) : null}
    </div>
  );
}