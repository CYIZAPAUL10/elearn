import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import JoinOrgForm from "@/components/auth/JoinOrgForm";
import ProgressSummary from "@/components/learner/ProgressSummary";
import UrlNotice from "@/components/ui/UrlNotice";
import { getMyCourses } from "@/lib/learning";
import { getCurrentUser, getOrganization } from "@/lib/session";
import { getAtProfile } from "@/lib/at.server";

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

  return (
    <>
      <h1>Welcome, {user.displayName}</h1>
      {notice === "joined" ? <UrlNotice message="You have joined your organisation." /> : null}
      <p>You are signed in with these roles: {user.roles.join(", ")}.</p>

      {org ? <p>Your organisation: {org.name}.</p> : null}

      <section aria-labelledby="courses-heading">
              {user.roles.includes("instructor") || user.roles.includes("admin") ? (
        <p>
          <Link href="/studio">Open the course studio</Link>
        </p>
      ) : null}
        <h2 id="courses-heading">Your courses</h2>
        {!courses.ok ? (
          <p>We could not load your courses. Please try again in a few minutes.</p>
        ) : courses.data.courses.length === 0 ? (
          <p>
            You are not enrolled in any course yet. Your organisation enrols you in courses, and
            they will appear here.
          </p>
        ) : (
          <ul className="course-list">
            {courses.data.courses.map((c) => (
              <li key={c.id} className="course-card">
                <h3>
                  <Link href={`/courses/${c.id}`} prefetch={false}>
                    {c.title}
                  </Link>
                </h3>
                {c.description ? <p>{c.description}</p> : null}
                <ProgressSummary
                  title={c.title}
                  completed={c.completedRequired}
                  required={c.requiredLessons}
                  percent={c.percent}
                />
                 {c.continueLessonId ? (
                  <p>
                    <Link href={`/courses/${c.id}/lessons/${c.continueLessonId}`} prefetch={false}>
                      Continue<span className="visually-hidden"> {c.title}</span>
                    </Link>
                  </p>
                ) : null}
                {c.complete ? (
                  <p>You have completed this course.</p>
                ) : !c.continueLessonId && c.totalLessons > 0 ? (
                  <p>You have finished all the lessons. Pass the required quizzes to complete the course.</p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
            <p>
        <Link href="/account">Your account</Link>
      </p>
      <p>
        <Link href="/certificates">Your certificates</Link>
      </p>
            {at.ok ? (
        <p>
          <Link href="/account/assistive-technology">Share how you use assistive technology (optional)</Link>
        </p>
      ) : null}
      {!org ? (
        <section aria-labelledby="join-heading">
          <h2 id="join-heading">Join your organisation</h2>
          <p>
            If your organisation gave you a join code, enter it here. You can do this once.
          </p>
          <JoinOrgForm />
        </section>
      ) : null}

      {user.roles.includes("admin") ? (
        <p>
          <Link href="/admin">Manage your organisation</Link>
        </p>
      ) : null}
    </>
  );
}