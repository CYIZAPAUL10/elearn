import type { Metadata } from "next";
import { Atkinson_Hyperlegible, Inter, Plus_Jakarta_Sans } from "next/font/google";
import { ArrowUp, Search } from "lucide-react";
import Link from "next/link";
import "./globals.css";
import styles from "./layout.module.css";
import { logoutAction } from "./actions/auth";
import Icon from "@/components/ui/Icon";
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
            <form className={styles.search} role="search" aria-label="Site" action="/catalog">
              <label className="visually-hidden" htmlFor="site-search">
                Search courses
              </label>
              <Icon icon={Search} className={styles.searchIcon} />
              <input id="site-search" className={styles.searchInput} type="search" name="q" placeholder="Search courses" maxLength={100} />
            </form>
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
                        <NavLink href="/preferences">Display settings</NavLink>
                      </li>
                      <li>
                        <NavLink href="/login" className={styles.outlined}>
                          Sign in
                        </NavLink>
                      </li>
                      <li>
                        <NavLink href="/register" className={styles.cta}>
                          Register
                        </NavLink>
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
              <span className={styles.logo} aria-hidden="true" />
              <p className={styles.footerName}>RATA Academy</p>
              <p className={styles.footerNote}>
                Accessible online courses from Rwanda Assistive Technology Access, so every learner can take
                part on their own terms.
              </p>
            </div>
            <nav aria-label="Footer" className={styles.footerCols}>
              <div>
                <h2 className={styles.footerHead}>Learn</h2>
                <ul>
                  <li>
                    <Link className={styles.footerLink} href="/catalog">Courses</Link>
                  </li>
                  <li>
                    <Link className={styles.footerLink} href="/preferences">Display settings</Link>
                  </li>
                </ul>
              </div>
              <div>
                <h2 className={styles.footerHead}>Account</h2>
                <ul>
                  {user ? (
                    <>
                      <li>
                        <Link className={styles.footerLink} href="/dashboard">Dashboard</Link>
                      </li>
                      <li>
                        <Link className={styles.footerLink} href="/certificates">Your certificates</Link>
                      </li>
                      <li>
                        <Link className={styles.footerLink} href="/account">Account settings</Link>
                      </li>
                    </>
                  ) : (
                    <>
                      <li>
                        <Link className={styles.footerLink} href="/login">Sign in</Link>
                      </li>
                      <li>
                        <Link className={styles.footerLink} href="/register">Register</Link>
                      </li>
                    </>
                  )}
                </ul>
              </div>
              <div>
                <h2 className={styles.footerHead}>Help</h2>
                <ul>
                  <li>
                    <a className={styles.footerLink} href="mailto:accessibility@rata.rw">Report an accessibility problem</a>
                  </li>
                </ul>
              </div>
            </nav>
            <div className={styles.footerBottom}>
              <p>&copy; {new Date().getFullYear()} Rwanda Assistive Technology Access</p>
              <a className={styles.footerLink} href="#main">
                Back to top
                <Icon icon={ArrowUp} />
              </a>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
