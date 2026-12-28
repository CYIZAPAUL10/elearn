import type { Metadata } from "next";
import { Accessibility, ArrowRight, Award, BookOpen, Building2, ChevronRight, CircleCheck, Clock, SquarePen, UserRound } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import JoinOrgForm from "@/components/auth/JoinOrgForm";
import CourseCard, { coverFor } from "@/components/learner/CourseCard";
import grid from "@/components/ui/CardGrid.module.css";
import EmptyState from "@/components/ui/EmptyState";
import form from "@/components/ui/Form.module.css";
import Icon from "@/components/ui/Icon";
import ProgressBar from "@/components/ui/ProgressBar";
import UrlNotice from "@/components/ui/UrlNotice";
import { getMyCourses } from "@/lib/learning";
import { getCurrentUser, getOrganization } from "@/lib/session";
import { getAtProfile } from "@/lib/at.server";
import styles from "./dashboard.module.css";
export const metadata: Metadata = { title: "Dashboard" };
export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const [org, courses, at, { notice }] = await Promise.all([
    getOrganization(),
    getMyCourses(),
    getAtProfile(),
    searchParams,
  ]);
  const canStudio = user.roles.includes("instructor") || user.roles.includes("admin");
  const all = courses.ok ? courses.data.courses : [];
  const resume = all.find((c) => c.continueLessonId);
  // Finished courses go last, so the ones to work on are easy to reach.
  const mine = [...all].sort((a, b) => Number(a.complete) - Number(b.complete));
  const done = all.filter((c) => c.complete).length;
  const started = all.filter((c) => !c.complete && c.percent > 0).length;
  const stats: Array<{ label: string; count: number; icon: LucideIcon }> = [
    { label: "in progress", count: started, icon: Clock },
    { label: "completed", count: done, icon: CircleCheck },
    { label: "not started", count: all.length - done - started, icon: BookOpen },
  ];
  const quickLinks: Array<{ href: string; label: string; icon: LucideIcon }> = [
    { href: "/account", label: "Your account", icon: UserRound },
    { href: "/certificates", label: "Your certificates", icon: Award },
  ];
  if (at.ok) {
    quickLinks.push({
      href: "/account/assistive-technology",
      label: "Share how you use assistive technology (optional)",
      icon: Accessibility,
    });
  }
  if (user.roles.includes("admin")) {
    quickLinks.push({ href: "/admin", label: "Manage your organisation", icon: Building2 });
  }
  return (
    <div className="page-wide">
      {notice === "joined" ? <UrlNotice message="You have joined your organisation." /> : null}
      <header className={styles.welcome}>
        <div className={styles.who}>
          <h1 className={styles.name}>Welcome, {user.displayName}</h1>
          <p className={styles.about}>
            {org ? `${org.name}. ` : ""}You are signed in with these roles: {user.roles.join(", ")}.
          </p>
        </div>
        {canStudio ? (
          <Link className={form.secondaryButton} href="/studio">
            <Icon icon={SquarePen} before />
            Open the course studio
          </Link>
        ) : null}
      </header>
      {resume ? (
        <section className={styles.resume} aria-labelledby="resume-heading">
          <div className={styles.resumeMain}>
            <p className={styles.eyebrow}>Where you left off</p>
            <h2 id="resume-heading" className={styles.resumeTitle}>{resume.title}</h2>
            <ProgressBar
              inverse
              label={`${resume.title} progress so far`}
              percent={resume.percent}
              caption={`${resume.percent}% complete, ${resume.completedRequired} of ${resume.requiredLessons} required lessons`}
            />
            <Link
              className={styles.primary}
              href={`/courses/${resume.id}/lessons/${resume.continueLessonId}`}
              prefetch={false}
            >
              Continue learning<span className="visually-hidden">: {resume.title}</span>
              <Icon icon={ArrowRight} />
            </Link>
          </div>
          <div className={styles.picture} aria-hidden="true">
            {resume.coverUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={resume.coverUrl} alt="" width={800} height={450} />
            ) : (
              <Icon icon={coverFor(resume.id)} />
            )}
          </div>
        </section>
      ) : null}
      {mine.length > 0 ? (
        <ul className={styles.stats} aria-label="Your courses at a glance">
          {stats.map((x) => (
            <li key={x.label} className={styles.stat}>
              <span className={styles.statIcon}>
                <Icon icon={x.icon} />
              </span>
              <span>
                <strong className={styles.count}>{x.count}</strong> {x.label}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      <div className={styles.layout}>
        <section className={styles.courses} aria-labelledby="courses-heading">
          <h2 id="courses-heading" className={styles.sectionTitle}>
            Your courses
          </h2>
          {!courses.ok ? (
            <p>We could not load your courses. Please try again in a few minutes.</p>
          ) : mine.length === 0 ? (
            <EmptyState icon={BookOpen} title="No courses yet">You are not enrolled in any course yet. Browse the course list and enrol yourself, and your courses will appear here. <Link href="/catalog">Browse courses</Link></EmptyState>
          ) : (
            <ul className={grid.grid}>
              {mine.map((c) => (
                <CourseCard key={c.id} course={c} />
              ))}
            </ul>
          )}
        </section>
        <aside className={styles.side} aria-labelledby="links-heading">
          <h2 id="links-heading" className={styles.sectionTitle}>
            Quick links
          </h2>
          <ul className={styles.links}>
            {quickLinks.map((l) => (
              <li key={l.href}>
                <Link className={styles.link} href={l.href}>
                  <Icon icon={l.icon} />
                  <span className={styles.linkText}>{l.label}</span>
                  <Icon icon={ChevronRight} />
                </Link>
              </li>
            ))}
          </ul>
        </aside>
      </div>
      {!org ? (
        <section className={styles.join} aria-labelledby="join-heading">
          <h2 id="join-heading">Join your organisation</h2>
          <p>If your organisation gave you a join code, enter it here. You can do this once.</p>
          <JoinOrgForm />
        </section>
      ) : null}
    </div>
  );
}
