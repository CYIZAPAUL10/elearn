import type { Metadata } from "next";
import { Accessibility, ArrowRight, Award, BookOpen, Building2, ChevronRight, SquarePen, UserRound } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import JoinOrgForm from "@/components/auth/JoinOrgForm";
import CourseCard from "@/components/learner/CourseCard";
import grid from "@/components/ui/CardGrid.module.css";
import EmptyState from "@/components/ui/EmptyState";
import hero from "@/components/ui/Hero.module.css";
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
  const resume = courses.ok ? courses.data.courses.find((c) => c.continueLessonId) : undefined;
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
      <section className={hero.hero} aria-labelledby="welcome-heading">
        <div className={hero.main}>
          <p className={hero.eyebrow}>Your dashboard</p>
          <h1 id="welcome-heading" className={hero.title}>
            Welcome, {user.displayName}
          </h1>
          <p className={hero.lead}>You are signed in with these roles: {user.roles.join(", ")}.</p>
          {org ? <p className={hero.lead}>Your organisation: {org.name}.</p> : null}
          <div className={hero.actions}>
            {resume ? (
              <Link
                className={hero.primary}
                href={`/courses/${resume.id}/lessons/${resume.continueLessonId}`}
                prefetch={false}
              >
                Continue learning<span className="visually-hidden">: {resume.title}</span>
                <Icon icon={ArrowRight} />
              </Link>
            ) : null}
            {canStudio ? (
              <Link className={hero.ghost} href="/studio">
                <Icon icon={SquarePen} />
                Open the course studio
              </Link>
            ) : null}
          </div>
        </div>
        {resume ? (
          <div className={hero.resume}>
            <p className={hero.resumeLabel}>Where you left off</p>
            <p className={hero.resumeTitle}>{resume.title}</p>
            <ProgressBar
              inverse
              label={`${resume.title} progress`}
              percent={resume.percent}
              caption={`${resume.percent}% complete, ${resume.completedRequired} of ${resume.requiredLessons} required lessons`}
            />
          </div>
        ) : null}
      </section>
      <div className={styles.layout}>
        <section className={styles.courses} aria-labelledby="courses-heading">
          <h2 id="courses-heading" className={styles.sectionTitle}>
            Your courses
          </h2>
          {!courses.ok ? (
            <p>We could not load your courses. Please try again in a few minutes.</p>
          ) : courses.data.courses.length === 0 ? (
            <EmptyState icon={BookOpen} title="No courses yet">You are not enrolled in any course yet. Browse the course list and enrol yourself, and your courses will appear here. <Link href="/catalog">Browse courses</Link></EmptyState>
          ) : (
            <ul className={grid.grid}>
              {courses.data.courses.map((c) => (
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