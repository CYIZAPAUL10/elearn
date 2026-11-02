"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./VideoPlayerSpike.module.css";

type Props = {
  src?: string;
  captionsSrc: string;
};

function formatTime(total: number) {
  const m = Math.floor(total / 60);
  const s = Math.floor(total % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

function speakTime(total: number) {
  const m = Math.floor(total / 60);
  const s = Math.floor(total % 60);
  const parts: string[] = [];
  if (m) parts.push(`${m} ${m === 1 ? "minute" : "minutes"}`);
  parts.push(`${s} ${s === 1 ? "second" : "seconds"}`);
  return parts.join(" ");
}

export default function VideoPlayerSpike({ src, captionsSrc }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [captionsOn, setCaptionsOn] = useState(true);
  const [rate, setRate] = useState(1);
  const [completed, setCompleted] = useState(false);
  const [error, setError] = useState(false);

  // Show or hide the caption track whenever the toggle changes.
  useEffect(() => {
    const track = videoRef.current?.textTracks[0];
    if (track) track.mode = captionsOn ? "showing" : "hidden";
  }, [captionsOn]);

    async function togglePlay() {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      try {
        await v.play();
      } catch {
        setError(true);
      }
    } else {
      v.pause();
    }
  }

  function onTimeUpdate() {
    const v = videoRef.current;
    if (!v) return;
    setCurrent(v.currentTime);
    if (v.duration > 0 && v.currentTime / v.duration >= 0.9) {
      setCompleted(true);
    }
  }

  return (
    <section aria-labelledby="player-heading" className={styles.player}>
      <h2 id="player-heading">Lesson video</h2>

            <video
        ref={videoRef}
        className={styles.video}
        src={src}
        preload="metadata"
        aria-label="Lesson video"
        onLoadedMetadata={(e) => {
          setDuration(e.currentTarget.duration);
          setError(false);
        }}
        onTimeUpdate={onTimeUpdate}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onError={() => setError(true)}
      >
        <track
          kind="captions"
          src={captionsSrc}
          srcLang="en"
          label="English"
          default
        />
      </video>

      {error ? (
        <div role="alert" className={styles.error}>
          <p>
            The video could not be loaded. The transcript below has the same
            information.
          </p>
          <button
            type="button"
            className={styles.btn}
            onClick={() => videoRef.current?.load()}
          >
            Try again
          </button>
        </div>
      ) : null}

      <div role="group" aria-label="Video controls" className={styles.controls}>
        <button type="button" className={styles.btn} onClick={togglePlay}>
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
            aria-valuetext={`${speakTime(current)} of ${speakTime(duration)}`}
            onChange={(e) => {
              const v = videoRef.current;
              if (v) v.currentTime = Number(e.target.value);
              setCurrent(Number(e.target.value));
            }}
          />
        </label>

        <span className={styles.time}>
          {formatTime(current)} / {formatTime(duration)}
        </span>

        <button
          type="button"
          className={styles.btn}
          aria-pressed={muted}
          onClick={() => {
            const next = !muted;
            setMuted(next);
            if (videoRef.current) videoRef.current.muted = next;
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
              const next = Number(e.target.value);
              setVolume(next);
              if (videoRef.current) videoRef.current.volume = next;
            }}
          />
        </label>

        <button
          type="button"
          className={styles.btn}
          aria-pressed={captionsOn}
          onClick={() => setCaptionsOn((on) => !on)}
        >
          Captions
        </button>

        <label className={styles.select}>
          <span>Speed</span>
          <select
            value={rate}
            onChange={(e) => {
              const next = Number(e.target.value);
              setRate(next);
              if (videoRef.current) videoRef.current.playbackRate = next;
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

      <div className={styles.completion}>
        <button
          type="button"
          className={styles.btn}
          onClick={() => setCompleted(true)}
          disabled={completed}
        >
          Mark lesson as complete
        </button>
        <p role="status">{completed ? "Lesson marked as complete." : ""}</p>
      </div>
    </section>
  );
}