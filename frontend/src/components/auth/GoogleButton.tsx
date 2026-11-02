import styles from "@/components/ui/Form.module.css";

export default function GoogleButton() {
  return (
    <p className={styles.alternative}>
      <a href="/api/auth/google/start" className={styles.secondaryButton}>
        Continue with Google
      </a>
    </p>
  );
}