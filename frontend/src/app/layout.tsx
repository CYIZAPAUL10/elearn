import type { Metadata } from "next";
import localFont from "next/font/local";
import { ArrowUp, BookOpen, LogIn, Search, UserPlus } from "lucide-react";
import { faUniversalAccess } from "@fortawesome/free-solid-svg-icons";
import Link from "next/link";
import "./globals.css";
import styles from "./layout.module.css";
import { logoutAction } from "./actions/auth";
import Icon from "@/components/ui/Icon";
import SocialIcon from "@/components/ui/SocialIcon";
import SolidIcon from "@/components/ui/SolidIcon";
import { NavLink } from "@/components/ui/NavLink";
import { PrimaryNav } from "@/components/ui/PrimaryNav";
import { ThemeSwitch } from "@/components/ui/ThemeSwitch";
import { UserMenu } from "@/components/ui/UserMenu";
import MustChangePassword from "@/components/account/MustChangePassword";
import { prefsToAttributes } from "@/lib/prefs";
import { resolvePrefs } from "@/lib/prefs.server";
import { SOCIAL_LINKS } from "@/lib/social";
import { getCurrentUser } from "@/lib/session";
// The font files are kept in the project (src/app/fonts), so a build never depends on Google.
const dyslexiaFont = localFont({
  src: [
    { path: "./fonts/atkinson-hyperlegible-latin-400.woff2", weight: "400", style: "normal" },
    { path: "./fonts/atkinson-hyperlegible-latin-700.woff2", weight: "700", style: "normal" },
  ],
  display: "swap",
  preload: false, // only downloaded when a learner picks the dyslexia-friendly font
  variable: "--font-dyslexia-face",
});
const bodyFont = localFont({
  src: "./fonts/inter-latin.woff2",
  weight: "100 900",
  display: "swap",
  variable: "--font-inter-face",
});
const displayFont = localFont({
  src: "./fonts/plus-jakarta-sans-latin.woff2",
  weight: "200 800",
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
              <nav aria-label="Primary" className={styles.nav}>
                {user ? (
                  <ul>
                    <li>
                      <NavLink href="/catalog">
                        <Icon icon={BookOpen} />
                        Courses
                      </NavLink>
                    </li>
                  </ul>
                ) : (
                  <PrimaryNav>
                    <ul>
                      <li>
                        <NavLink href="/catalog">
                        <Icon icon={BookOpen} />
                        Courses
                      </NavLink>
                      </li>
                      <li>
                        <NavLink href="/login" className={styles.outlined}>
                          <Icon icon={LogIn} />
                          Sign in
                        </NavLink>
                      </li>
                      <li>
                        <NavLink href="/register" className={styles.cta}>
                          <Icon icon={UserPlus} />
                          Register
                        </NavLink>
                      </li>
                    </ul>
                  </PrimaryNav>
                )}
              </nav>
              <Link className={styles.round} href="/preferences">
                <SolidIcon icon={faUniversalAccess} size={24} />
                <span className="visually-hidden">Display settings</span>
              </Link>
              <ThemeSwitch theme={prefs.theme} />
              {user ? (
                <UserMenu
                  name={user.displayName}
                  roleLabel={isAdmin ? "Administrator" : canStudio ? "Instructor" : "Learner"}
                  canStudio={canStudio}
                  isAdmin={isAdmin}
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
              <div className={styles.footerName}>RATA Academy</div>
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
                    <Link className={styles.footerLink} href="/faq">FAQs</Link>
                  </li>
                  <li>
                    <a className={styles.footerLink} href="mailto:accessibility@rata.rw">Report an accessibility problem</a>
                  </li>
                </ul>
              </div>
            </nav>
            {SOCIAL_LINKS.length > 0 ? (
              <nav aria-label="Social media" className={styles.social}>
                <h2 className={styles.footerHead}>Follow us</h2>
                <ul>
                  {SOCIAL_LINKS.map((s) => (
                    <li key={s.name}>
                      <a className={styles.socialLink} href={s.href} rel="noopener">
                        <span className="visually-hidden">RATA on {s.name}</span>
                        <SocialIcon name={s.name} />
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>
            ) : null}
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
