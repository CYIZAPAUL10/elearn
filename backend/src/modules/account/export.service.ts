import { db } from "../../lib/db";
import { readProfile } from "../at/at.service";
import type { AtKey } from "../at/crypto";

const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);

// Everything the platform holds about one person, in plain words. Passwords and hashes are never included.
export async function buildExport(userId: string, atKeys: AtKey[] | null) {
  const user = await db.user.findUnique({
    where: { id: userId },
    include: {
      roles: true,
      identities: true,
      organization: { select: { name: true } },
      displayPreference: true,
    },
  });
  if (!user) return null;

  const [enrollments, progress, attempts, certificates] = await Promise.all([
    db.enrollment.findMany({
      where: { userId },
      include: { course: { select: { title: true } } },
      orderBy: { enrolledAt: "asc" },
    }),
    db.lessonProgress.findMany({
      where: { userId },
      include: { lesson: { select: { title: true, module: { select: { courseId: true } } } } },
      orderBy: { lastVisitedAt: "asc" },
    }),
    db.quizAttempt.findMany({
      where: { userId },
      include: { quiz: { select: { title: true, module: { select: { courseId: true } } } } },
      orderBy: { startedAt: "asc" },
    }),
    db.certificate.findMany({ where: { userId }, orderBy: { issuedAt: "asc" } }),
  ]);

  const courseTitle = new Map(enrollments.map((e) => [e.courseId, e.course.title]));
  const titleFor = (courseId: string) => courseTitle.get(courseId) ?? null;
  const at = atKeys ? await readProfile(userId, atKeys) : null;
  const pref = user.displayPreference;

  return {
    exportedAt: new Date().toISOString(),
    about: "A copy of the personal data this platform holds about you. Passwords are never included.",
    account: {
      id: user.id,
      displayName: user.displayName,
      email: user.email,
      username: user.username,
      emailVerifiedAt: iso(user.emailVerifiedAt),
      createdAt: iso(user.createdAt),
      lastLoginAt: iso(user.lastLoginAt),
      roles: user.roles.map((r) => r.role),
      organisation: user.organization?.name ?? null,
      signInMethods: [...(user.passwordHash ? ["password"] : []), ...user.identities.map((i) => String(i.provider))],
    },
    displaySettings: pref
      ? {
          fontFamily: pref.fontFamily,
          textScale: pref.textScale,
          lineSpacing: pref.lineSpacing,
          letterSpacing: pref.letterSpacing,
          readingWidth: pref.readingWidth,
          theme: pref.theme,
          reduceMotion: pref.reduceMotion,
          underlineLinks: pref.underlineLinks,
        }
      : null,
    enrolments: enrollments.map((e) => ({ course: e.course.title, enrolledAt: iso(e.enrolledAt), status: e.status })),
    lessonProgress: progress.map((p) => ({
      course: titleFor(p.lesson.module.courseId),
      lesson: p.lesson.title,
      status: p.status,
      completedAt: iso(p.completedAt),
      lastVisitedAt: iso(p.lastVisitedAt),
    })),
    quizAttempts: attempts.map((a) => ({
      course: titleFor(a.quiz.module.courseId),
      quiz: a.quiz.title,
      attemptNumber: a.number,
      status: a.status,
      startedAt: iso(a.startedAt),
      submittedAt: iso(a.submittedAt),
      scorePercent: a.scorePct,
      passed: a.passed,
      answers: a.answers,
    })),
    certificates: certificates.map((c) => ({
      code: c.code,
      recipientName: c.recipientName,
      course: c.courseTitle,
      organisation: c.organizationName,
      issuedAt: iso(c.issuedAt),
      replacedByNewerCertificate: c.supersededAt !== null,
    })),
    assistiveTechnology: at
      ? { choices: at.selection, agreedOn: iso(at.consentAt), textVersion: at.version }
      : null,
  };
}