import type { Metadata } from "next";
import { Atkinson_Hyperlegible, Inter, Plus_Jakarta_Sans } from "next/font/google";
import Link from "next/link";
import "./globals.css";
import styles from "./layout.module.css";
import { logoutAction } from "./actions/auth";
import { NavLink } from "@/components/ui/NavLink";
import { PrimaryNav } from "@/components/ui/PrimaryNav";
import { ThemeSwitch } from "@/components/ui/ThemeSwitch";
import { UserMenu } from "@/components/ui/UserMenu";
import MustChangePassword from "@/components/account/MustChangePassword";
import { prefsToAttributes } from "@/lib/prefs";
import { resolvePrefs } from "@/lib/prefs.server";
import { getCurrentUser } from "@/lib/session";
const dyslexiaFont = Atkinson_Hyperlegible({
  weight: ["400", "700"],
  subsets: ["latin"],
  display: "swap",
  preload: false, // only downloaded when a learner picks the dyslexia-friendly font
  variable: "--font-dyslexia-face",
});
const bodyFont = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter-face",
});
const displayFont = Plus_Jakarta_Sans({
  weight: ["700", "800"],
  subsets: ["latin"],
  display: "swap",
  variable: "--font-display-face",
});
export const metadata: Metadata = {
  title: {
    default: "RATA Academy",
    template: "%s | RATA Academy",
  },
  description: "Accessible online courses from Rwanda Assistive Technology Access.",
};
export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  const prefs = await resolvePrefs(user);
  const canStudio = user ? user.roles.includes("instructor") || user.roles.includes("admin") : false;
  const isAdmin = user ? user.roles.includes("admin") : false;
  return (
    <html
      lang="en"
      className={`${dyslexiaFont.variable} ${bodyFont.variable} ${displayFont.variable}`}
      {...prefsToAttributes(prefs)}
    >
      <body>
        <a className={styles.skipLink} href="#main">
          Skip to main content
        </a>
        <header className={styles.header}>
          <div className={styles.headerInner}>
            <Link className={styles.brand} href="/">
              <span className={styles.logo} aria-hidden="true" />
              <span className={styles.brandText}>
                <span className={styles.brandName}>RATA Academy</span>
                <span className={styles.brandOrg}>Rwanda Assistive Technology Access</span>
              </span>
            </Link>
            <div className={styles.actions}>
              <nav aria-label="Primary" className={styles.nav}><PrimaryNav>
                <ul>
                  {user ? (
                    <>
                      <li>
                        <NavLink href="/catalog">Courses</NavLink>
                      </li>
                      {canStudio ? (
                        <li>
                          <NavLink href="/studio">Course studio</NavLink>
                        </li>
                      ) : null}
                      {isAdmin ? (
                        <li>
                          <NavLink href="/admin">Admin</NavLink>
                        </li>
                      ) : null}
                    </>
                  ) : (
                    <>
                      <li>
                        <NavLink href="/catalog">Courses</NavLink>
                      </li>
                      <li>
                        <NavLink href="/login">Sign in</NavLink>
                      </li>
                      <li>
                        <Link href="/register" className={styles.cta}>
                          Register
                        </Link>
                      </li>
                      <li>
                        <Link href="/preferences" className={styles.outlined}>
                          Display settings
                        </Link>
                      </li>
                    </>
                  )}
                </ul>
              </PrimaryNav></nav>
              <ThemeSwitch theme={prefs.theme} />
              {user ? (
                <UserMenu
                  name={user.displayName}
                  roleLabel={isAdmin ? "Administrator" : canStudio ? "Instructor" : "Learner"}
                  signOutAction={logoutAction}
                />
              ) : null}
            </div>
          </div>
        </header>
        <main id="main" tabIndex={-1} className={styles.main}>
          {user?.mustChangePassword ? <MustChangePassword /> : children}
        </main>
        <footer className={styles.footer}>
          <div className={styles.footerInner}>
            <div className={styles.footerBrand}>
              <p className={styles.footerName}>RATA Academy</p>
              <p className={styles.footerNote}>Rwanda Assistive Technology Access. &copy; {new Date().getFullYear()}</p>
            </div>
            <nav aria-label="Footer" className={styles.footerNav}>
              <ul>
                <li>
                  <a className={styles.footerLink} href="#main">Back to top</a>
                </li>
                <li>
                  <a className={styles.footerLink} href="mailto:accessibility@rata.rw">Report an accessibility problem</a>
                </li>
              </ul>
            </nav>
          </div>
        </footer>
      </body>
    </html>
  );
}