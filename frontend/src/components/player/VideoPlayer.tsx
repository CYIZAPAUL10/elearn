"use client";
import { Captions, Maximize, Minimize, Pause, PictureInPicture2, Play, Volume2, VolumeX } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { getEditorCsrfToken } from "@/app/actions/editor";
import Icon from "@/components/ui/Icon";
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
// Captions are lifted so the control bar on top of the video never covers them.
function liftCaptions(track: TextTrack) {
  for (const cue of Array.from(track.cues ?? [])) {
    if ("line" in cue) (cue as VTTCue).line = -5;
  }
}
function speak(t: number) {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${m ? `${m} ${m === 1 ? "minute" : "minutes"} ` : ""}${s} ${s === 1 ? "second" : "seconds"}`;
}
export default function VideoPlayer({ src, captionsSrc, transcript, visualDescription, label, autoComplete }: Props) {
  const router = useRouter();
  const ref = useRef<HTMLVideoElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const sent = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [captionsOn, setCaptionsOn] = useState(true);
  const [error, setError] = useState(false);
  const [done, setDone] = useState("");
  const [canFull, setCanFull] = useState(false);
  const [isFull, setIsFull] = useState(false);
  const [canPip, setCanPip] = useState(false);
  const [isPip, setIsPip] = useState(false);
  const [awake, setAwake] = useState(true);
  const [started, setStarted] = useState(false);
  const idleTimer = useRef<number | undefined>(undefined);
  // Any movement, click or key press shows the controls. They hide only while the video plays.
  function wake() {
    setAwake(true);
    window.clearTimeout(idleTimer.current);
    idleTimer.current = window.setTimeout(() => setAwake(false), 3000);
  }
  useEffect(() => () => window.clearTimeout(idleTimer.current), []);
  useEffect(() => {
    const track = ref.current?.textTracks[0];
    if (track) track.mode = captionsOn ? "showing" : "hidden";
    const lift = () => {
      if (track) liftCaptions(track);
    };
    lift();
    const el = ref.current?.querySelector("track");
    el?.addEventListener("load", lift);
    return () => el?.removeEventListener("load", lift);
  }, [captionsOn]);
  // Full screen and picture in picture appear only where the browser supports them.
  useEffect(() => {
    setCanFull(document.fullscreenEnabled === true);
    setCanPip(document.pictureInPictureEnabled === true);
    const v = ref.current;
    const onFull = () => setIsFull(document.fullscreenElement === frameRef.current);
    const pipOn = () => setIsPip(true);
    const pipOff = () => setIsPip(false);
    document.addEventListener("fullscreenchange", onFull);
    v?.addEventListener("enterpictureinpicture", pipOn);
    v?.addEventListener("leavepictureinpicture", pipOff);
    return () => {
      document.removeEventListener("fullscreenchange", onFull);
      v?.removeEventListener("enterpictureinpicture", pipOn);
      v?.removeEventListener("leavepictureinpicture", pipOff);
    };
  }, []);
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
  async function toggleFull() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await frameRef.current?.requestFullscreen();
    } catch {
      // The browser refused. The video still works in the page.
    }
  }
  async function togglePip() {
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await ref.current?.requestPictureInPicture();
    } catch {
      // The browser refused. The video still works in the page.
    }
  }
  return (
    <div className={styles.player}>
      <div
        ref={frameRef}
        className={!started ? `${styles.frame} ${styles.fresh}` : playing && !awake ? `${styles.frame} ${styles.idle}` : styles.frame}
        onMouseMove={wake}
        onPointerDown={wake}
        onKeyDown={wake}
      >
        <div className={styles.stage}>
        <video
          ref={ref}
          className={styles.video}
          src={src}
          preload="metadata"
          aria-label={label}
          onClick={() => void toggle()}
          onLoadedMetadata={(e) => {
            setDuration(e.currentTarget.duration);
            setError(false);
          }}
          onTimeUpdate={(e) => {
            const t = e.currentTarget.currentTime;
            setCurrent(t);
            if (reachedThreshold(t, e.currentTarget.duration)) void complete();
          }}
          onPlay={() => { setPlaying(true); setStarted(true); }}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
          onError={() => setError(true)}
        >
          {captionsSrc ? <track kind="captions" src={captionsSrc} srcLang="en" label="English" default /> : null}
        </video>
        {!playing && !error ? (
          <span className={styles.bigPlay} aria-hidden="true">
            <Icon icon={Play} />
          </span>
        ) : null}
        </div>
        {error ? (
          <div role="alert" className={styles.error}>
            <p>The video could not be loaded. The transcript below has the same information.</p>
            <button type="button" className={styles.textBtn} onClick={() => ref.current?.load()}>
              Try again
            </button>
          </div>
        ) : null}
        <div role="group" aria-label="Video controls" className={styles.controls}>
          <label className={styles.seek}>
            <span className="visually-hidden">Seek</span>
            <input
              type="range"
              className={`${styles.range} ${styles.seekInput}`}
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
          <div className={styles.bar}>
            <div className={styles.left}>
              <button type="button" className={styles.btn} onClick={toggle}>
                <Icon icon={playing ? Pause : Play} />
                <span className={styles.label}>{playing ? "Pause" : "Play"}</span>
              </button>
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
                <Icon icon={muted ? VolumeX : Volume2} />
                <span className={styles.label}>Mute</span>
              </button>
              <label className={styles.volume}>
                <span className="visually-hidden">Volume</span>
                <input
                  type="range"
                  className={`${styles.range} ${styles.volumeInput}`}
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
              <span className={styles.time}>
                {fmt(current)} / {fmt(duration)}
              </span>
            </div>
            <div className={`${styles.right} ${styles.rightGroup}`}>
              <label className={styles.speed}>
                <span className="visually-hidden">Speed</span>
                <select
                  className={styles.speedSelect}
                  defaultValue={1}
                  onChange={(e) => {
                    if (ref.current) ref.current.playbackRate = Number(e.target.value);
                  }}
                >
                  <option value={0.75}>0.75x</option>
                  <option value={1}>1x</option>
                  <option value={1.25}>1.25x</option>
                  <option value={1.5}>1.5x</option>
                  <option value={2}>2x</option>
                </select>
              </label>
              {captionsSrc ? (
                <button type="button" className={styles.btn} aria-pressed={captionsOn} onClick={() => setCaptionsOn((o) => !o)}>
                  <Icon icon={Captions} />
                  <span className={styles.label}>Captions</span>
                </button>
              ) : null}
              {canPip ? (
                <button type="button" className={styles.btn} aria-pressed={isPip} onClick={() => void togglePip()}>
                  <Icon icon={PictureInPicture2} />
                  <span className={styles.label}>Picture in picture</span>
                </button>
              ) : null}
              {canFull ? (
                <button type="button" className={styles.btn} onClick={() => void toggleFull()}>
                  <Icon icon={isFull ? Minimize : Maximize} />
                  <span className={styles.label}>{isFull ? "Exit full screen" : "Full screen"}</span>
                </button>
              ) : null}
            </div>
          </div>
        </div>
      </div>
      <p role="status" className={styles.status}>{done}</p>
      {visualDescription ? (
        <details className={`lesson-video-details ${styles.details}`}>
          <summary>What the video shows</summary>
          <p className={`lesson-transcript ${styles.transcript}`}>{visualDescription}</p>
        </details>
      ) : null}
      {transcript ? (
        <details className={`lesson-video-details ${styles.details}`}>
          <summary>Transcript</summary>
          <p className={`lesson-transcript ${styles.transcript}`}>{transcript}</p>
        </details>
      ) : null}
    </div>
  );
}