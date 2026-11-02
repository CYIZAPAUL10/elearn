import styles from "./Form.module.css";

export default function SubmitButton({
  children,
  pending,
}: {
  children: React.ReactNode;
  pending?: boolean;
}) {
  return (
    <button type="submit" className={styles.button}>
      {pending ? "Please wait…" : children}
    </button>
  );
}