import styles from "./ProgressBar.module.css";
/** Native progress element with a visible caption. */
export default function ProgressBar({
  label,
  percent,
  caption,
  inverse,
}: {
  label: string;
  percent: number;
  caption?: string;
  /** use on the navy panel */
  inverse?: boolean;
}) {
  const value = Math.max(0, Math.min(100, Math.round(percent)));
  return (
    <div className={`${styles.wrap} ${inverse ? styles.inverse : ""}`}>
      <progress
        className={styles.bar}
        value={value}
        max={100}
        aria-label={label}
        aria-valuetext={caption ?? `${value}%`}
      >
        {value}%
      </progress>
      {caption ? <p className={styles.caption}>{caption}</p> : null}
    </div>
  );
}