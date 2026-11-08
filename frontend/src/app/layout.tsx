import { headers } from "next/headers";
import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import styles from "./layout.module.css";
import { logoutAction } from "./actions/auth";
import { getCurrentUser } from "@/lib/session";

export const metadata: Metadata = {
  title: {
    default: "Accessible Learning",
    template: "%s | Accessible Learning",
  },
  description: "An accessible e-learning platform for NGOs.",
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html lang="en" data-theme="light">
            <head>
        <meta name="csp-nonce" content={nonce} />
      </head>
      <body>
        <a className={styles.skipLink} href="#main">
          Skip to main content
        </a>
        <header className={styles.header}>
          <Link className={styles.brand} href="/">
            Accessible Learning
          </Link>
          <nav aria-label="Primary" className={styles.nav}>
            <ul>
              <li>
                <Link href="/">Home</Link>
              </li>
              {user ? (
                <>
                  <li>
                    <Link href="/dashboard">Dashboard</Link>
                  </li>
                                    {user.roles.includes("admin") ? (
                    <li>
                      <Link href="/admin">Admin</Link>
                    </li>
                  ) : null}
                  <li>
                    <form action={logoutAction}>
                      <button type="submit" className={styles.linkButton}>
                        Sign out
                      </button>
                    </form>
                  </li>
                </>
              ) : (
                <>
                  <li>
                    <Link href="/login">Sign in</Link>
                  </li>
                  <li>
                    <Link href="/register">Register</Link>
                  </li>
                </>
              )}
            </ul>
          </nav>
        </header>
        <main id="main" tabIndex={-1} className={styles.main}>
          {children}
        </main>
        <footer className={styles.footer}>
          <p>
            <a href="mailto:accessibility@example.org">
              Report an accessibility problem
            </a>
          </p>
        </footer>
      </body>
    </html>
  );
}